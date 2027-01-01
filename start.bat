@echo off
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. Lutfen Node.js v18+ kurun: https://nodejs.org
  pause
  exit /b 1
)

if not exist "dist\index.html" (
  if not exist "node_modules" (
    echo Bagimliliklar kuruluyor...
    call npm install || exit /b 1
  )
  echo Arayuz derleniyor...
  call npm run build || exit /b 1
)

node server.mjs
