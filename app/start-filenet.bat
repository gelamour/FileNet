@echo off
setlocal
title FileNet (Hot Reload)
chcp 65001 >nul

pushd "%~dp0" >nul 2>&1
if errorlevel 1 (
  echo [FileNet] Failed to enter app directory: %~dp0
  pause
  exit /b 1
)

where node >nul 2>&1
if errorlevel 1 (
  echo [FileNet] Node.js not found. Please install Node.js 20+: https://nodejs.org/
  popd
  pause
  exit /b 1
)

echo [FileNet] Checking Umi-OCR auto-start...
node "server\start-umi.mjs"

echo [FileNet] Starting server with hot reload (watching server/)...
node --watch --watch-path=server "server\index.mjs"
set "EXIT_CODE=%ERRORLEVEL%"

popd
if not "%EXIT_CODE%"=="0" (
  echo.
  echo [FileNet] Server exited with error code %EXIT_CODE%.
  pause
)
exit /b %EXIT_CODE%
