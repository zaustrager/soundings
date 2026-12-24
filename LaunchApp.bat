@echo off
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is required to run Soundings. Please install Node.js 18+ from https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules\electron\dist\electron.exe" (
  echo Installing dependencies for first launch...
  call npm.cmd install
  if errorlevel 1 (
    echo Dependency installation failed. Press any key to exit.
    pause >nul
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo Building Soundings for first launch...
  call npm.cmd run build
  if errorlevel 1 (
    echo Build failed. Press any key to exit.
    pause >nul
    exit /b 1
  )
)

if not exist "dist-electron\electron\main.js" (
  echo Building Electron main process...
  call npm.cmd run build:electron
  if errorlevel 1 (
    echo Build failed. Press any key to exit.
    pause >nul
    exit /b 1
  )
)

start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
exit /b 0
