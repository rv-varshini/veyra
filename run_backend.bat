@echo off
cd /d "%~dp0"
set PYTHONPATH=%~dp0
echo ========================================================
echo   Starting MillCore HRMS Backend on http://localhost:8000
echo   API Docs: http://localhost:8000/docs
echo ========================================================
backend\venv\Scripts\python.exe -m uvicorn backend.app.main:app --reload --port 8000
pause

