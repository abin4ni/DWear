# Windows PowerShell 5.1. Run in a new, non-transcribed -NoProfile process.
[CmdletBinding()]
param([switch]$StorageOnly, [switch]$SyncPreview)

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
    $child.StartInfo.WorkingDirectory = $root
    $child.StartInfo.UseShellExecute = $false
    $child.StartInfo.RedirectStandardInput = $true
    # Only the child receives this environment. No inherited test credentials or debug traces.
    foreach ($name in @($child.StartInfo.EnvironmentVariables.Keys)) {
        if ($name -match '^(DWEAR_TEST_.*|NODE_OPTIONS|NODE_DEBUG.*|SSLKEYLOGFILE|NODE_TLS_REJECT_UNAUTHORIZED)$') {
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
        $child.WaitForExit()
        if ($child.ExitCode -ne 0) { throw 'Not verified' }
    } finally {
        $child.Dispose()
    }
}

$values = @()
$result = 1
$step = 'test URL or production exclusion check'
try {
    if ($StorageOnly -and $SyncPreview) { throw 'Choose one mode' }
    $target = (Read-Host 'DWear-Test Project URL (https://<project-ref>.supabase.co)').Trim()
    if ($target -cnotmatch '\Ahttps://[a-z0-9]{20}\.supabase\.co/?\z') { throw 'Invalid URL' }
    $target = $target.TrimEnd('/')
    Invoke-DWearLauncher '--check-target' $target
    $hostname = ([Uri]$target).Host
    Write-Host "DWear-Test target: $hostname"
    if ($SyncPreview) {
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
    foreach ($label in 'DWear-Test Publishable Key', 'Password for dwear-test-a@example.com', 'Password for dwear-test-b@example.com') {
        $values += (Read-Host $label -AsSecureString)
        if ($values[-1].Length -eq 0) { throw 'Empty value' }
    }
    $step = 'authentication or permission checks'
    Invoke-DWearLauncher '--run' $target $confirmation $values
    $result = 0
} catch {
    Write-Host "NOT VERIFIED at $step. No automatic retry." -ForegroundColor Yellow
} finally {
    foreach ($value in $values) { $value.Dispose() }
    $values = $null
}
exit $result
