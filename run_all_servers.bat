@echo off
echo ========================================================
echo   Launching MillCore HRMS Backend and Frontend Servers
echo ========================================================
start "MillCore Backend (Port 8000)" cmd /k "cd /d %~dp0 && set PYTHONPATH=%~dp0 && backend\venv\Scripts\python.exe -m uvicorn backend.app.main:app --reload --port 8000"
start "MillCore Frontend (Port 3000)" cmd /k "cd /d %~dp0frontend && npm run dev"
echo.
echo Both servers have been launched in separate persistent windows!
echo Backend:  http://localhost:8000 (API Docs: http://localhost:8000/docs)
echo Frontend: http://localhost:3000
echo.
