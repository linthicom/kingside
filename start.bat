@echo off
rem Starts Kingside on http://localhost:8080 and opens it in your browser.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org or run:  python -m http.server 8080
  pause
  exit /b 1
)
start "" http://localhost:8080
node serve.js 8080
