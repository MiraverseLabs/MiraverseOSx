param([string]$UvExecutable = '', [switch]$TestSpeech)
$ErrorActionPreference = 'Stop'
$gameRoot = Split-Path -Parent $PSScriptRoot
if (-not $UvExecutable) {
    $existingUv = Get-Command uv -ErrorAction SilentlyContinue
    if ($existingUv) { $UvExecutable = $existingUv.Source }
    else {
        $toolDirectory = Join-Path $env:LOCALAPPDATA 'MiraverseOSx/tts-tooling'
        $UvExecutable = Join-Path $toolDirectory 'bin/uv.exe'
        if (-not (Test-Path -LiteralPath $UvExecutable)) {
            & python -m pip install --target $toolDirectory 'uv==0.13.12'
            if ($LASTEXITCODE -ne 0) { throw 'Could not install the speech environment manager.' }
        }
    }
}
$speechDirectory = Join-Path $gameRoot '.venv-tts'
$speechPython = Join-Path $speechDirectory 'Scripts/python.exe'
if (-not (Test-Path -LiteralPath $speechPython)) {
    & $UvExecutable venv --python 3.14 $speechDirectory
    if ($LASTEXITCODE -ne 0) { throw 'Could not create the dedicated speech environment.' }
}
& $UvExecutable pip sync --python $speechPython --torch-backend cu128 --link-mode copy (Join-Path $gameRoot 'mai_tts/requirements.lock.txt')
if ($LASTEXITCODE -ne 0) { throw 'Speech dependency installation failed.' }
& $UvExecutable pip check --python $speechPython
if ($LASTEXITCODE -ne 0) { throw 'Speech dependency verification failed.' }
if ($TestSpeech) {
    Push-Location $gameRoot
    try {
        & $speechPython -X utf8 -m unittest mai_tts.test_mai_tts
        if ($LASTEXITCODE -ne 0) { throw 'Speech verification failed.' }
    } finally { Pop-Location }
}
Write-Output "MAI speech environment ready: $speechPython"
