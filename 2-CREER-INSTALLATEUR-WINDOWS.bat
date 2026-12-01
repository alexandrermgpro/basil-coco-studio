@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist node_modules\electron call npm install
call npm run build
echo.
echo  L installateur est dans le dossier dist.
start "" dist
pause
