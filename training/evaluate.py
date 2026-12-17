"""Re-evaluate a saved BankGuard model on a stratified hold-out split.

Usage:
    python training/evaluate.py --data dataset/bank_churn.csv --model models/xgb_churn_model.joblib
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split

sys.path.insert(0, str(Path(__file__).resolve().parent))
from train import clean  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", type=Path, default=Path("dataset/bank_churn.csv"))
    parser.add_argument("--model", type=Path, default=Path("models/xgb_churn_model.joblib"))
    parser.add_argument("--out", type=Path, default=Path("models/evaluation_report.json"))
    args = parser.parse_args()

    artifact = joblib.load(args.model)
    pipeline, features = artifact["pipeline"], artifact["features"]
    df = clean(pd.read_csv(args.data))
    X, y = df[features], df["Exited"]

    # Same seed as training reproduces the identical hold-out rows.
    _, X_test, _, y_test = train_test_split(X, y, test_size=0.2, stratify=y, random_state=42)
    proba = pipeline.predict_proba(X_test)[:, 1]
    pred = (proba >= 0.5).astype(int)

    report = {
        "rows": int(len(y_test)),
        "accuracy": round(float(accuracy_score(y_test, pred)), 4),
        "precision": round(float(precision_score(y_test, pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_test, pred, zero_division=0)), 4),
        "f1": round(float(f1_score(y_test, pred, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(y_test, proba)), 4),
        "average_precision": round(float(average_precision_score(y_test, proba)), 4),
        "confusion_matrix": confusion_matrix(y_test, pred).tolist(),
        "classification_report": classification_report(y_test, pred, digits=4),
        "calibration": {
            "mean_predicted": round(float(np.mean(proba)), 4),
            "observed_rate": round(float(np.mean(y_test)), 4),
        },
    }
    args.out.write_text(json.dumps(report, indent=2))
    print(json.dumps({k: v for k, v in report.items() if k != "classification_report"}, indent=2))


if __name__ == "__main__":
    main()
