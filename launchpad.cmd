@echo off
rem Double-click to run Launchpad. It sets itself up the first time.
cd /d "%~dp0"
node bin/run.mjs %*
if errorlevel 1 pause
