@echo off
rem Garde la fenetre ouverte quoi qu il arrive (pour voir les messages)
if /i not "%~1"=="go" (
  cmd /k ""%~f0" go"
  exit /b
)
title Basil et Coco Studio
cd /d "%~dp0"
echo.
echo  === Basil et Coco Studio ===
echo  Dossier : %cd%
echo.
if not exist "package.json" (
  echo  [ERREUR] package.json introuvable dans ce dossier.
  echo  As-tu bien fait clic droit sur le zip puis Extraire tout ?
  echo  Lance ce fichier depuis le dossier extrait, pas depuis l interieur du zip.
  goto :fin
)
where node >nul 2>nul
if errorlevel 1 (
  echo  [ERREUR] Node.js n est pas installe sur ce PC.
  echo  Installe la version LTS sur https://nodejs.org/fr puis relance ce fichier.
  start "" https://nodejs.org/fr
  goto :fin
)
for /f "delims=" %%v in ('node -v') do echo  Node.js %%v
if not exist "node_modules\electron\dist" (
  echo  Premiere installation : telechargement des composants, 1 a 3 minutes...
  call npm install
  if errorlevel 1 (
    echo.
    echo  [ERREUR] L installation a echoue. Envoie une capture de cette fenetre a Claude.
    goto :fin
  )
)
echo  Lancement de Basil et Coco Studio...
call npm start
echo.
echo  L appli s est fermee. Si c etait une erreur, envoie une capture de cette fenetre a Claude.
:fin
echo.
pause
