$ErrorActionPreference = 'Stop'
$gameRoot = Split-Path -Parent $PSScriptRoot
$pythonPath = $env:MIRAVERSE_PYTHON
if (-not $pythonPath) {
    $pythonPath = Join-Path $gameRoot '.venv/Scripts/python.exe'
}
if (-not (Test-Path -LiteralPath $pythonPath)) {
    throw 'Python environment missing. Install simulation/requirements-observatory.txt in .venv or set MIRAVERSE_PYTHON.'
}

$existing = Get-NetTCPConnection -LocalPort 8768 -State Listen -ErrorAction SilentlyContinue
if ($existing) {
    throw "Port 8768 is already in use (process $($existing[0].OwningProcess)). Stop the conflicting service before starting Solara."
}

# Scope Solara's watcher to the simulation source instead of the whole repository.
Push-Location (Join-Path $gameRoot 'simulation')
try {
    # Solara recognizes localhost as a secure local cookie origin. Stay on
    # loopback while avoiding its HTTP/IP-address SameSite fallback warning.
    & $pythonPath -m solara run dashboard.py --host localhost --port 8768 --no-open --no-check-version
    exit $LASTEXITCODE
} finally {
    Pop-Location
}
