@echo off
cd /d "%~dp0"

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
