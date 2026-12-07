# Run backend and frontend in two PowerShell windows (Windows 10/11).
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

if (-not (Test-Path "models\xgb_churn_model.joblib")) {
    Write-Host "No trained model found. Training a fresh model first..."
    python dataset/generate_dataset.py
    python training/train.py
    python training/evaluate.py
    python training/explain.py
}

Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root\backend'; python -m uvicorn app.main:app --reload --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root\frontend'; npm run dev"
Write-Host "Backend: http://localhost:8000/docs"
Write-Host "Frontend: http://localhost:5173"
