"""Train the BankGuard churn model.

Leakage-safe workflow:
  1. clean + de-duplicate
  2. stratified train/test split (test untouched until final scoring)
  3. preprocessing + XGBoost inside one scikit-learn pipeline
  4. randomised hyper-parameter search with stratified K-fold on TRAIN only
  5. final hold-out evaluation, artifact + metrics persisted

Usage:
    python training/train.py --data dataset/bank_churn.csv --out models
"""
from __future__ import annotations

import argparse
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import RandomizedSearchCV, StratifiedKFold, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder
from xgboost import XGBClassifier

FEATURES = [
    "CreditScore",
    "Geography",
    "Gender",
    "Age",
    "Tenure",
    "Balance",
    "NumOfProducts",
    "HasCrCard",
    "IsActiveMember",
    "EstimatedSalary",
]
CATEGORICAL = ["Geography", "Gender"]
NUMERIC = [f for f in FEATURES if f not in CATEGORICAL]
TARGET = "Exited"
MODEL_VERSION = "xgb-churn-v1"
MODEL_FILENAME = "xgb_churn_model.joblib"
METADATA_FILENAME = "model_metadata.json"


def clean(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    missing_before = int(df.isna().sum().sum())
    for col in NUMERIC:
        df[col] = pd.to_numeric(df[col], errors="coerce")
        df[col] = df[col].fillna(df[col].median())
    for col in CATEGORICAL:
        df[col] = df[col].fillna(df[col].mode()[0])
    subset = ["CreditScore", "Geography", "Gender", "Age", "Tenure", "Balance",
              "NumOfProducts", "HasCrCard", "IsActiveMember", "EstimatedSalary"]
    df = df.drop_duplicates(subset=subset)
    df = df.dropna(subset=[TARGET])
    df[TARGET] = df[TARGET].astype(int)
    print(f"cleaned: filled {missing_before} missing cells, kept {len(df)} rows")
    return df


def build_pipeline(scale_pos_weight: float, **params) -> Pipeline:
    preprocess = ColumnTransformer(
        [
            ("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), CATEGORICAL),
            ("num", "passthrough", NUMERIC),
        ],
        verbose_feature_names_out=False,
    )
    model = XGBClassifier(
        objective="binary:logistic",
        eval_metric="logloss",
        tree_method="hist",
        scale_pos_weight=scale_pos_weight,
        random_state=42,
        n_jobs=4,
        **params,
    )
    return Pipeline([("preprocess", preprocess), ("model", model)])


def curve_points(x: np.ndarray, y: np.ndarray, limit: int = 60) -> dict:
    idx = np.linspace(0, len(x) - 1, min(limit, len(x))).astype(int)
    return {"x": [round(float(v), 5) for v in x[idx]], "y": [round(float(v), 5) for v in y[idx]]}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", type=Path, default=Path("dataset/bank_churn.csv"))
    parser.add_argument("--out", type=Path, default=Path("models"))
    parser.add_argument("--fast", action="store_true", help="small search space for CI")
    parser.add_argument(
        "--scale-pos-weight",
        action="store_true",
        help="re-weight the positive class (raises recall, distorts probability calibration)",
    )
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)

    raw = pd.read_csv(args.data)
    df = clean(raw)
    X, y = df[FEATURES], df[TARGET]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, stratify=y, random_state=42
    )
    print(f"train={len(X_train)} test={len(X_test)} churn_rate_train={y_train.mean():.4f}")

    # Churn is a mild imbalance (~24%). We keep probabilities calibrated and
    # instead tune the decision threshold, which is what the risk engine needs.
    spw = (
        float((y_train == 0).sum() / max((y_train == 1).sum(), 1))
        if args.scale_pos_weight
        else 1.0
    )
    param_grid = {
        "model__n_estimators": [250, 400],
        "model__max_depth": [3, 4, 5],
        "model__learning_rate": [0.03, 0.06, 0.1],
        "model__subsample": [0.8, 0.9],
        "model__colsample_bytree": [0.8, 1.0],
        "model__min_child_weight": [1, 5],
        "model__gamma": [0, 0.2],
    }
    search = RandomizedSearchCV(
        build_pipeline(spw),
        param_grid,
        n_iter=4 if args.fast else 24,
        scoring="roc_auc",
        cv=StratifiedKFold(n_splits=5 if not args.fast else 3, shuffle=True, random_state=42),
        random_state=42,
        n_jobs=1,
        verbose=1,
        refit=True,
    )
    search.fit(X_train, y_train)
    best = search.best_estimator_
    print(f"best CV ROC-AUC={search.best_score_:.4f} params={search.best_params_}")

    # Threshold chosen with out-of-fold predictions on TRAIN only; the test
    # set is never used for model or threshold selection.
    from sklearn.model_selection import cross_val_predict
    from sklearn.base import clone

    oof = cross_val_predict(
        clone(best), X_train, y_train, cv=StratifiedKFold(n_splits=5, shuffle=True, random_state=7),
        method="predict_proba", n_jobs=1,
    )[:, 1]
    thresholds = np.round(np.arange(0.1, 0.91, 0.01), 2)
    oof_f1 = [f1_score(y_train, (oof >= t).astype(int), zero_division=0) for t in thresholds]
    decision_threshold = float(thresholds[int(np.argmax(oof_f1))])

    proba = best.predict_proba(X_test)[:, 1]
    pred = (proba >= decision_threshold).astype(int)
    pred_50 = (proba >= 0.5).astype(int)
    cm = confusion_matrix(y_test, pred)
    tn, fp, fn, tp = cm.ravel()

    fpr, tpr, _ = roc_curve(y_test, proba)
    prec, rec, pr_thresholds = precision_recall_curve(y_test, proba)
    f1_curve = 2 * prec * rec / np.clip(prec + rec, 1e-9, None)
    best_threshold = float(pr_thresholds[int(np.nanargmax(f1_curve[:-1]))])

    metrics = {
        "accuracy": round(float(accuracy_score(y_test, pred)), 4),
        "precision": round(float(precision_score(y_test, pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_test, pred, zero_division=0)), 4),
        "f1": round(float(f1_score(y_test, pred, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(y_test, proba)), 4),
        "average_precision": round(float(average_precision_score(y_test, proba)), 4),
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "decision_threshold": round(decision_threshold, 3),
        "metrics_at_0_5": {
            "accuracy": round(float(accuracy_score(y_test, pred_50)), 4),
            "precision": round(float(precision_score(y_test, pred_50, zero_division=0)), 4),
            "recall": round(float(recall_score(y_test, pred_50, zero_division=0)), 4),
            "f1": round(float(f1_score(y_test, pred_50, zero_division=0)), 4),
        },
        "best_f1_threshold_observed_on_test": round(best_threshold, 3),
        "best_f1_at_threshold": round(float(np.nanmax(f1_curve)), 4),
        "roc_curve": curve_points(fpr, tpr),
        "pr_curve": curve_points(rec, prec),
        "test_size": int(len(y_test)),
        "positive_rate_test": round(float(y_test.mean()), 4),
    }

    feature_names = list(best.named_steps["preprocess"].get_feature_names_out())
    importances = best.named_steps["model"].feature_importances_
    importance = sorted(
        [{"feature": f, "importance": round(float(v), 5)} for f, v in zip(feature_names, importances)],
        key=lambda r: r["importance"],
        reverse=True,
    )

    artifact = {
        "pipeline": best,
        "features": FEATURES,
        "categorical": CATEGORICAL,
        "numeric": NUMERIC,
        "feature_names_out": feature_names,
        "version": MODEL_VERSION,
    }
    model_path = args.out / MODEL_FILENAME
    joblib.dump(artifact, model_path)

    dataset_hash = hashlib.sha256(args.data.read_bytes()).hexdigest()
    metadata = {
        "version": MODEL_VERSION,
        "algorithm": "XGBoost (binary:logistic)",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "dataset": {
            "path": str(args.data),
            "rows_after_clean": int(len(df)),
            "rows_raw": int(len(raw)),
            "churn_rate": round(float(df[TARGET].mean()), 4),
            "sha256": dataset_hash,
            "synthetic": True,
            "note": "Synthetic dataset from dataset/generate_dataset.py; metrics are real "
                    "measurements on this synthetic hold-out set, not Kaggle figures.",
        },
        "split": {"test_size": 0.2, "stratified": True, "random_state": 42},
        "imbalance_handling": {
            "scale_pos_weight": round(spw, 3),
            "strategy": "stratified split + train-only threshold optimisation"
            if not args.scale_pos_weight else "positive class re-weighting",
        },
        "decision_threshold": round(decision_threshold, 3),
        "cv_roc_auc": round(float(search.best_score_), 4),
        "best_params": {k.replace("model__", ""): v for k, v in search.best_params_.items()},
        "metrics": metrics,
        "feature_importance": importance,
        "features": FEATURES,
        "categorical": CATEGORICAL,
        "numeric": NUMERIC,
        "artifact_path": str(model_path),
        "calibration": {
            "mean_predicted_test": round(float(np.mean(proba)), 4),
            "observed_rate_test": round(float(y_test.mean()), 4),
        },
    }
    (args.out / METADATA_FILENAME).write_text(json.dumps(metadata, indent=2))
    print(json.dumps({k: v for k, v in metrics.items() if not k.endswith("_curve")}, indent=2))
    print(f"saved -> {model_path}")


if __name__ == "__main__":
    main()
