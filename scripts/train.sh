#!/usr/bin/env bash
# Full reproducible ML pipeline.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
python dataset/generate_dataset.py --rows 12000 --seed 42
python training/train.py
python training/evaluate.py
python training/explain.py
echo "Artifacts written to models/"
