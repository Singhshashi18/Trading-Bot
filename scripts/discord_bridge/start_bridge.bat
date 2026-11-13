@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel% equ 0 (
  py -3 launcher.py %*
) else (
  where python >nul 2>nul
  if errorlevel 1 (
    echo Install Python 3.10 or newer from python.org, select Add Python to PATH, then try again.
    pause
    exit /b 1
  )
  python launcher.py %*
)
set "BRIDGE_EXIT=%errorlevel%"
pause
exit /b %BRIDGE_EXIT%
