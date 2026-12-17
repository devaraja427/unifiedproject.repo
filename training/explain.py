"""Global SHAP explanation report for the saved model.

Usage:
    python training/explain.py --data dataset/bank_churn.csv --sample 1500
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import shap

sys.path.insert(0, str(Path(__file__).resolve().parent))
from train import clean  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", type=Path, default=Path("dataset/bank_churn.csv"))
    parser.add_argument("--model", type=Path, default=Path("models/xgb_churn_model.joblib"))
    parser.add_argument("--sample", type=int, default=1500)
    parser.add_argument("--out", type=Path, default=Path("models/global_shap.json"))
    args = parser.parse_args()

    artifact = joblib.load(args.model)
    pipeline, features = artifact["pipeline"], artifact["features"]
    df = clean(pd.read_csv(args.data))
    sample = df.sample(n=min(args.sample, len(df)), random_state=7)
    X = sample[features]
    X_t = pipeline.named_steps["preprocess"].transform(X)
    names = list(pipeline.named_steps["preprocess"].get_feature_names_out())

    explainer = shap.TreeExplainer(pipeline.named_steps["model"])
    values = np.asarray(explainer.shap_values(X_t))
    if values.ndim == 3:
        values = values[:, :, 1]
    mean_abs = np.abs(values).mean(axis=0)

    def direction(i: int) -> str:
        # Sign of the value/attribution correlation is a robust global
        # direction signal, unlike the mean SHAP of a skewed feature.
        corr = float(np.corrcoef(X_t[:, i], values[:, i])[0, 1]) if np.std(X_t[:, i]) > 0 else 0.0
        return "increases churn" if corr >= 0 else "decreases churn"

    ranking = sorted(
        [
            {
                "feature": n,
                "mean_abs_shap": round(float(v), 5),
                "direction": direction(i),
            }
            for i, (n, v) in enumerate(zip(names, mean_abs))
        ],
        key=lambda r: r["mean_abs_shap"],
        reverse=True,
    )
    args.out.write_text(json.dumps({"sample_size": len(X), "ranking": ranking}, indent=2))
    for row in ranking[:10]:
        print(f"{row['feature']:<28} {row['mean_abs_shap']:.4f}  {row['direction']}")


if __name__ == "__main__":
    main()
