@echo off
chcp 65001 >nul
title Basil et Coco Studio - installation et lancement
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js n est pas installe sur ce PC. Installe la version LTS puis relance ce fichier.
  start https://nodejs.org/fr
  pause
  exit /b 1
)
if not exist node_modules\electron (
  echo  Premiere installation : telechargement des composants, patiente 1 a 3 minutes...
  call npm install
  if errorlevel 1 (
    echo  L installation a echoue. Envoie une capture de cette fenetre a Claude.
    pause
    exit /b 1
  )
)
echo  Lancement de Basil et Coco Studio...
call npm start
