@echo off
if /i not "%~1"=="go" (
  cmd /k ""%~f0" go"
  exit /b
)
title Basil et Coco Studio - creation de l installateur
cd /d "%~dp0"
echo.
echo  === Creation de l installateur Windows (2 a 5 minutes) ===
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo  [ERREUR] Node.js introuvable. Installe la version LTS sur https://nodejs.org/fr
  goto :fin
)
echo  Mise a jour des composants...
call npm install
if errorlevel 1 goto :erreur
if exist "dist" rmdir /s /q "dist"
call npm run build
if errorlevel 1 goto :erreur
for %%f in ("dist\Basil-et-Coco-Studio-Setup-*.exe") do set "SETUP=%%~ff"
if not defined SETUP goto :erreur
echo.
echo  Installateur pret : %SETUP%
echo  Il se lance : suis les etapes (Suivant, Installer, Terminer).
echo  Ensuite, l icone Basil et Coco Studio est sur ton bureau.
start "" "%SETUP%"
goto :fin
:erreur
echo.
echo  [ERREUR] La creation a echoue. Envoie une capture de cette fenetre a Claude.
:fin
echo.
pause
