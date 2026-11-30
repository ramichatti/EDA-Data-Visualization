@echo off
REM DataVision - mode developpement (rechargement a chaud)
cd /d "%~dp0"
start "DataVision API" cmd /k backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --port 8000
cd frontend
start "DataVision UI" cmd /k npm run dev
start "" http://localhost:5173
