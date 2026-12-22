@echo off
setlocal
chcp 65001 >nul
node "%~dp0enable.mjs" %*
if errorlevel 1 (
  pause
  exit /b 1
)
pause
