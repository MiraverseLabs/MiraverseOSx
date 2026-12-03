$ErrorActionPreference = 'Stop'
$gameRoot = Split-Path -Parent $PSScriptRoot
$pythonPath = $env:MIRAVERSE_PYTHON
if (-not $pythonPath) {
    $pythonPath = Join-Path $gameRoot '.venv/Scripts/python.exe'
}
if (-not (Test-Path -LiteralPath $pythonPath)) {
    throw 'Python environment missing. Install simulation/requirements-observatory.txt in .venv or set MIRAVERSE_PYTHON.'
}

# Clear any stale Observatory listener still holding port 8768 so run.bat never fails with WinError 10048.
$existing = Get-NetTCPConnection -LocalPort 8768 -State Listen -ErrorAction SilentlyContinue
if ($existing) {
    foreach ($conn in $existing) {
        $proc = Get-Process -Id $conn.OwningProcess -ErrorAction SilentlyContinue
        if ($proc -and $proc.ProcessName -match '^python') {
            Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
        }
    }
    Start-Sleep -Milliseconds 500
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
