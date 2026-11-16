Set-Location $PSScriptRoot
$env:PYTHONPATH = $PSScriptRoot
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  Starting MillCore HRMS Backend on http://localhost:8000" -ForegroundColor Green
Write-Host "  Interactive Swagger Docs: http://localhost:8000/docs" -ForegroundColor Yellow
Write-Host "========================================================" -ForegroundColor Cyan

& "$PSScriptRoot\backend\venv\Scripts\python.exe" -m uvicorn backend.app.main:app --reload --port 8000

