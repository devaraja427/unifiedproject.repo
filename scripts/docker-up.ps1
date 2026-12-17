# One-command Docker Desktop start on Windows.
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Host "Created .env from .env.example. Change JWT_SECRET before production."
}

docker compose up --build -d
Write-Host "Waiting for the stack to become healthy..."
docker compose ps
Write-Host "Frontend: http://localhost:3000"
Write-Host "API docs: http://localhost:8000/docs"
Write-Host "Pull the local LLM with: docker compose exec ollama ollama pull qwen2.5:7b"
