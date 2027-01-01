@echo off
cd /d "%~dp0backend"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22.17 or newer with npm first.
  pause
  exit /b 1
)
node -e "process.exit(require('node:sqlite').DatabaseSync ? 0 : 1)" 2>nul
if errorlevel 1 (
  echo Please update Node.js to version 22.17 or newer.
  pause
  exit /b 1
)
if not exist node_modules\express\package.json (
  echo Installing QuietFit server dependencies for the first run...
  call npm ci --omit=dev
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
node local.js --open
pause
