@echo off
title MiraverseOSx Launcher
echo ========================================================
echo   Starting MiraverseOSx + Native .NET Living World
echo ========================================================
echo.

cd /d "%~dp0"

echo The backend will be built before services start.
echo Open http://localhost:3000 when Vite reports that it is ready.
echo Integrated World Observatory: http://localhost:5000/observatory.html
echo Native Living World API: http://localhost:5000/api/livingworld/health
echo (No Solara or Python runtime required for normal gameplay.)
echo Press Ctrl+C here to stop all services started by this launcher.
echo.

:: Use the shared startup command so a failed build stops startup and
:: all services remain attached to this launcher instead of orphaned windows.
call npm start
if errorlevel 1 (
    echo.
    echo Startup failed. Review the error above.
    pause
    exit /b 1
)
