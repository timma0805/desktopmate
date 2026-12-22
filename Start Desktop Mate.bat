@echo off
cd /d "%~dp0"
if not exist "node_modules\electron\dist\electron.exe" (
  echo First run: installing, this takes a minute...
  call npm install
)
start "" "node_modules\electron\dist\electron.exe" .
