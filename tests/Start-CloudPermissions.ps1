# Windows PowerShell 5.1. Run in a new, non-transcribed -NoProfile process.
[CmdletBinding()]
param([switch]$StorageOnly, [switch]$SyncPreview, [switch]$ReleaseB3, [switch]$ReadinessC3)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$node = (Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source

function Invoke-DWearLauncher([string]$Mode, [string]$Target, [string]$Confirmation, [Security.SecureString[]]$Values) {
    $child = New-Object System.Diagnostics.Process
    $child.StartInfo.FileName = $node
    $child.StartInfo.Arguments = "tests/cloud-launch.mjs $Mode"
    if ($StorageOnly -and $Mode -eq '--run') { $child.StartInfo.Arguments += ' --storage-only' }
    if ($SyncPreview -and $Mode -eq '--run') { $child.StartInfo.Arguments += ' --sync-preview' }
    if ($ReleaseB3 -and $Mode -eq '--run') { $child.StartInfo.Arguments += ' --release-b3' }
    if ($ReadinessC3 -and $Mode -eq '--run') { $child.StartInfo.Arguments += ' --readiness-c3' }
    $child.StartInfo.WorkingDirectory = $root
    $child.StartInfo.UseShellExecute = $false
    $child.StartInfo.RedirectStandardInput = $true
    # Only the child receives this environment. No inherited test credentials or debug traces.
    foreach ($name in @($child.StartInfo.EnvironmentVariables.Keys)) {
        if ($name -match '^(DWEAR_TEST_.*|DEBUG|PWDEBUG|PLAYWRIGHT_.*|NODE_OPTIONS|NODE_DEBUG.*|SSLKEYLOGFILE|NODE_TLS_REJECT_UNAUTHORIZED)$') {
            $child.StartInfo.EnvironmentVariables.Remove($name)
        }
    }
    try {
        [void]$child.Start()
        # Write directly to the pipe. Avoid the console code page, BOM and shell expansion.
        $writer = [IO.StreamWriter]::new($child.StandardInput.BaseStream, [Text.UTF8Encoding]::new($false))
        try {
            $writer.WriteLine($Target)
            if ($Mode -eq '--run') {
                $writer.WriteLine($Confirmation)
                foreach ($value in $Values) {
                    $writer.WriteLine([Net.NetworkCredential]::new('', $value).Password)
                }
            }
        } finally {
            $writer.Dispose()
        }
        if ($ReleaseB3 -or $ReadinessC3) {
            $timeout = if ($Mode -eq '--check-target') { 30000 } else { 1200000 }
            if (-not $child.WaitForExit($timeout)) {
                Write-Host 'DWear launcher timeout. Stopping the test process tree.'
                & "$env:SystemRoot\System32\taskkill.exe" /PID $child.Id /T /F *> $null
                if (-not $child.HasExited) { $child.Kill() }
                throw 'Timeout'
            }
        } else { $child.WaitForExit() }
        if ($child.ExitCode -ne 0) {
            if ($ReleaseB3) { Write-Host "B.3 launcher stopped (Node exit $($child.ExitCode))." }
            throw 'Not verified'
        }
    } finally {
        $child.Dispose()
    }
}

$values = @()
$result = 1
$step = 'test URL or production exclusion check'
try {
    if ($ReadinessC3 -and ($StorageOnly -or $SyncPreview -or $ReleaseB3)) { throw 'Choose one mode' }
    if (($StorageOnly -and $SyncPreview) -or ($ReleaseB3 -and ($StorageOnly -or $SyncPreview))) { throw 'Choose one mode' }
    $target = (Read-Host 'DWear-Test Project URL (https://<project-ref>.supabase.co)').Trim()
    if ($target -cnotmatch '\Ahttps://[a-z0-9]{20}\.supabase\.co/?\z') { throw 'Invalid URL' }
    $target = $target.TrimEnd('/')
    Invoke-DWearLauncher '--check-target' $target
    $hostname = ([Uri]$target).Host
    Write-Host "DWear-Test target: $hostname"
    if ($ReadinessC3) {
        Write-Host 'DWear-Test ONLY. C.3 will create synthetic records, private images and tombstones. Test data remains.'
    } elseif ($ReleaseB3) {
        Write-Host 'DWear-Test ONLY. Confirming authorizes B.1 and B.3 synthetic writes, private images and tombstones. Test data remains.'
    } elseif ($SyncPreview) {
        Write-Host 'DWear-Test sync preview: changes WILL upload to this test project. Synthetic data only.'
        if ((Read-Host 'Type DWear-Test to confirm the isolated project and opt in') -cne 'DWear-Test') {throw 'Cancelled'}
    } elseif ($StorageOnly) {
        Write-Host 'Storage only: synthetic objects, no Data API or tombstones. Up to 50 MiB of size probes.'
    } else {
        Write-Host 'FULL RUN: synthetic rows and Storage objects. Test tombstones remain.'
    }
    $step = 'target confirmation'
    $confirmation = Read-Host 'Check the DWear-Test Dashboard and retype the hostname only to continue'
    if ($confirmation -cne $hostname) { throw 'Cancelled' }
    $step = 'masked input'
    foreach ($label in 'DWear-Test Publishable Key', 'Test A email', 'Test A password', 'Test B email', 'Test B password') {
        $values += (Read-Host $label -AsSecureString)
        if ($values[-1].Length -eq 0) { throw 'Empty value' }
    }
    $step = 'authentication or permission checks'
    Invoke-DWearLauncher '--run' $target $confirmation $values
    $result = 0
    if ($ReadinessC3) { Write-Host 'C.3 REAL PASS' }
    if ($ReleaseB3) { Write-Host 'B.3 REAL PASS' }
} catch {
    if ($ReadinessC3) { Write-Host 'C.3 REAL FAIL / NOT VERIFIED' }
    Write-Host "NOT VERIFIED at $step. No automatic retry." -ForegroundColor Yellow
    if ($ReleaseB3) { Write-Host 'B.3 REAL FAIL / NOT VERIFIED' }
} finally {
    foreach ($value in $values) { $value.Dispose() }
    $values = $null
}
exit $result
