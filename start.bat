@echo off
REM DataVision - lancement en un clic (Windows)
cd /d "%~dp0"
title DataVision

if not exist "backend\.venv\Scripts\python.exe" (
  echo [DataVision] Creation de l'environnement Python...
  python -m venv backend\.venv || goto :error
  backend\.venv\Scripts\python.exe -m pip install --upgrade pip
  backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt || goto :error
)

if not exist "frontend\dist\index.html" (
  echo [DataVision] Construction de l'interface web...
  pushd frontend
  call npm install || goto :error
  call npm run build || goto :error
  popd
)

echo [DataVision] Demarrage sur http://127.0.0.1:8000
start "" http://127.0.0.1:8000
backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
goto :eof

:error
echo [DataVision] Une erreur est survenue. Verifiez que Python 3.11+ et Node.js 20+ sont installes.
pause
