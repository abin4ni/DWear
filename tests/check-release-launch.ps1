# Local only. A masked-input request is always a failure, before any login is possible.
$ErrorActionPreference = 'Stop'
$target = 'https://zzzzzzzzzzzzzzzzzzzz.supabase.co'
$launcher = Join-Path $PSScriptRoot 'Start-CloudPermissions.ps1'
foreach ($case in 'cancel','mismatch','invalid','exclusive','releaseCancel','releaseMismatch','releaseExclusive','releaseStorage') {
    $answers = @($target,'DWear-Test','wrong.invalid')
    $mode = '-SyncPreview'
    $prompts = 2
    switch ($case) {
        'cancel' { $answers[1] = 'no' }
        'mismatch' { $prompts = 3 }
        'invalid' { $answers[0] = 'http://invalid'; $prompts = 1 }
        'exclusive' { $mode += ' -StorageOnly'; $prompts = 0 }
        'releaseCancel' { $mode = '-ReleaseB3'; $answers[1] = '' }
        'releaseMismatch' { $mode = '-ReleaseB3'; $answers[1] = 'wrong.invalid' }
        'releaseExclusive' { $mode = '-ReleaseB3 -SyncPreview'; $prompts = 0 }
        'releaseStorage' { $mode = '-ReleaseB3 -StorageOnly'; $prompts = 0 }
    }
    $stub = @(
        '$global:count = 0'
        '$answers = @(''ANSWER1'',''ANSWER2'',''ANSWER3'')'
        'function Read-Host([string]$Prompt,[switch]$AsSecureString) {'
        '    if ($AsSecureString -or $global:count -ge 3) { [Environment]::Exit(91) }'
        '    Write-Host ''Offline prompt'''
        '    $global:count++'
        '    return $answers[$global:count-1]'
        '}'
        '& ''LAUNCHER'' MODE'
        'exit $LASTEXITCODE'
    ) -join [Environment]::NewLine
    $stub = $stub.Replace('LAUNCHER',$launcher.Replace("'","''")).Replace('MODE',$mode)
    for ($i=0; $i -lt 3; $i++) { $stub = $stub.Replace(('ANSWER'+($i+1)), $answers[$i]) }
    $enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($stub))
    $out = @(& powershell.exe -NoProfile -ExecutionPolicy Bypass -OutputFormat Text -EncodedCommand $enc 2>$null)
    if ($LASTEXITCODE -ne 1 -or @($out -match 'Offline prompt').Count -ne $prompts -or
        !($out -match 'NOT VERIFIED at') -or ($out -match 'REAL PASS') -or
        ($mode.Contains('-ReleaseB3') -and !($out -match 'B.3 REAL FAIL'))) { throw "Guard failed $case" }
    Write-Output "OFFLINE PASS $case stopped before credential input or login (mock Read-Host)"
}
