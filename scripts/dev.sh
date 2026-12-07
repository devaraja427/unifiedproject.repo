#!/usr/bin/env bash
# Run backend and frontend together for local development.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [ ! -f models/xgb_churn_model.joblib ]; then
  echo "No trained model found. Training a fresh model first..."
  python dataset/generate_dataset.py
  python training/train.py
  python training/evaluate.py
  python training/explain.py
fi

trap 'kill 0' INT TERM EXIT
(cd backend && python -m uvicorn app.main:app --reload --port 8000) &
(cd frontend && npm run dev) &
wait
