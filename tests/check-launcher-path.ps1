# Offline parent captures all child output. Never print even synthetic login data.
param([ValidateSet('parent','success','fail','readiness')][string]$Scenario='parent')
$ErrorActionPreference='Stop'
if ($Scenario -eq 'parent') {
    foreach ($case in 'fail','success') {
        $ErrorActionPreference='Continue' # Capture expected stderr without throwing NativeCommandError.
        $output = & powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $PSCommandPath -Scenario $case 2>&1
        $code = $LASTEXITCODE
        $log = $output -join [Environment]::NewLine
        if ($log -match 'sb_publishable_|fixture\.|mock-|unsettled top-level await|exit 13') { throw 'Unexpected disclosure or cycle' }
        $stages = @($output | Where-Object { $_ -match '^REAL CHECK [A-Za-z0-9 .\/-]+$' })
        if (!$stages.Count -or $log -notmatch 'Verified A/B' -or $log -notmatch 'REAL CHECK garments / schema cache') {
            throw "Offline $case did not reach REAL CHECK (exit $code)"
        }
        if ($case -eq 'fail') {
            if ($code -ne 1 -or $log -notmatch 'B.3 REAL FAIL' -or $log -match 'REAL PASS|foundation stub') { throw 'Failure exit mismatch' }
        } elseif ($code -ne 0 -or $log -notmatch 'OFFLINE foundation stub' -or $log -notmatch 'PASS Headless workflow complete' -or $log -notmatch 'B.3 REAL PASS') {
            throw "Offline success exit $code, last stage $($stages[-1])"
        }
        Write-Output "OFFLINE PASS PowerShell -> cloud-launch -> release-b3 -> REAL CHECK / $case / exit $code (mock only)"
    }
    exit 0
}

$env:DWEAR_FIXTURE=$Scenario
$script:count=0
function Read-Host([string]$Prompt,[switch]$AsSecureString) {
    $script:count++
    if ($script:count -eq 1) { return 'https://zzzzzzzzzzzzzzzzzzzz.supabase.co' }
    if ($script:count -eq 2) { return 'zzzzzzzzzzzzzzzzzzzz.supabase.co' }
    if (!$AsSecureString) { throw 'Mask required' }
    if ($Prompt -like '* email') { return ConvertTo-SecureString ([guid]::NewGuid().ToString()+'@example.com') -AsPlainText -Force }
    $prefix=if ($script:count -eq 3) { 'sb_publishable_' } else { 'mock-' }
    return ConvertTo-SecureString ($prefix+[guid]::NewGuid().ToString()) -AsPlainText -Force
}
# Inject a fetch stub only into the in-memory test instance. No CLI mock switch.
$source=Get-Content (Join-Path $PSScriptRoot 'Start-CloudPermissions.ps1') -Raw
$source=$source.Replace('Split-Path -Parent $PSScriptRoot','Split-Path -Parent $script:fixtureDir')
$script:fixtureDir=$PSScriptRoot
$source=$source.Replace('"tests/cloud-launch.mjs $Mode"','"--import=./tests/launcher-fixture.mjs tests/cloud-launch.mjs $Mode"')
if (!$source.Contains('--import=./tests/launcher-fixture.mjs') -or $source.Contains('"tests/cloud-launch.mjs $Mode"')) { throw 'Missing preload' }
if ($Scenario -eq 'readiness') {
    # Do not label an offline fixture as real acceptance.
    $source=$source.Replace('C.3 REAL','OFFLINE C.3 MOCK')
    & ([scriptblock]::Create($source)) -ReadinessC3
} else { & ([scriptblock]::Create($source)) -ReleaseB3 }
exit $LASTEXITCODE
