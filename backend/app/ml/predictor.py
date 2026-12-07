"""Model loading, inference and per-customer SHAP explanations."""
from __future__ import annotations

import json
import math
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

FEATURE_LABELS = {
    "CreditScore": "Credit score",
    "Geography": "Geography",
    "Gender": "Gender",
    "Age": "Age",
    "Tenure": "Tenure (years)",
    "Balance": "Account balance",
    "NumOfProducts": "Number of products",
    "HasCrCard": "Has credit card",
    "IsActiveMember": "Active member",
    "EstimatedSalary": "Estimated salary",
}

FEATURE_ORDER = [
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


class ModelUnavailable(RuntimeError):
    pass


class ChurnPredictor:
    """Thread-safe wrapper around the Joblib artifact produced by training/train.py."""

    def __init__(self, model_path: str, metadata_path: str) -> None:
        self.model_path = Path(model_path)
        self.metadata_path = Path(metadata_path)
        self._lock = threading.Lock()
        self._artifact: dict | None = None
        self._metadata: dict | None = None
        self._explainer = None
        self._load_error: str | None = None

    # ------------------------------------------------------------------ load
    def load(self, force: bool = False) -> None:
        if self._artifact is not None and not force:
            return
        with self._lock:
            if self._artifact is not None and not force:
                return
            if not self.model_path.exists():
                self._load_error = (
                    f"Model artifact not found at {self.model_path}. "
                    "Run: python training/train.py"
                )
                raise ModelUnavailable(self._load_error)
            self._artifact = joblib.load(self.model_path)
            self._metadata = (
                json.loads(self.metadata_path.read_text()) if self.metadata_path.exists() else {}
            )
            self._explainer = None
            self._load_error = None

    @property
    def ready(self) -> bool:
        try:
            self.load()
            return True
        except ModelUnavailable:
            return False

    @property
    def version(self) -> str:
        self.load()
        return self._artifact.get("version", "unknown")

    @property
    def metadata(self) -> dict:
        self.load()
        return self._metadata or {}

    @property
    def decision_threshold(self) -> float:
        meta = self.metadata
        return float(meta.get("decision_threshold", 0.5))

    # -------------------------------------------------------------- inference
    def _frame(self, features: dict[str, Any]) -> pd.DataFrame:
        missing = [f for f in FEATURE_ORDER if f not in features]
        if missing:
            raise ValueError(f"Missing features: {missing}")
        row = {f: features[f] for f in FEATURE_ORDER}
        for col in ("CreditScore", "Age", "Tenure", "NumOfProducts", "HasCrCard", "IsActiveMember"):
            row[col] = int(row[col])
        for col in ("Balance", "EstimatedSalary"):
            row[col] = float(row[col])
        return pd.DataFrame([row], columns=FEATURE_ORDER)

    def predict_proba(self, features: dict[str, Any]) -> float:
        self.load()
        proba = self._artifact["pipeline"].predict_proba(self._frame(features))[0, 1]
        return float(proba)

    def _get_explainer(self):
        if self._explainer is None:
            import shap

            self._explainer = shap.TreeExplainer(self._artifact["pipeline"].named_steps["model"])
        return self._explainer

    def explain(self, features: dict[str, Any], top_k: int = 6) -> dict[str, Any]:
        """Return SHAP contributions aggregated back to the original features."""
        self.load()
        pipeline = self._artifact["pipeline"]
        frame = self._frame(features)
        transformed = pipeline.named_steps["preprocess"].transform(frame)
        names = list(pipeline.named_steps["preprocess"].get_feature_names_out())

        values = np.asarray(self._get_explainer().shap_values(transformed))
        if values.ndim == 3:  # (n, features, classes)
            values = values[0, :, 1]
        else:
            values = values[0]
        base_value = float(np.ravel(self._get_explainer().expected_value)[-1])

        grouped: dict[str, float] = {}
        for name, value in zip(names, values):
            base_feature = name.split("_")[0] if name.startswith(("Geography_", "Gender_")) else name
            grouped[base_feature] = grouped.get(base_feature, 0.0) + float(value)

        factors = []
        for feature, contribution in grouped.items():
            if abs(contribution) < 1e-6:
                continue
            factors.append(
                {
                    "feature": feature,
                    "label": FEATURE_LABELS.get(feature, feature),
                    "value": features[feature],
                    "contribution": round(contribution, 4),
                    "direction": "increases" if contribution > 0 else "decreases",
                }
            )
        factors.sort(key=lambda f: abs(f["contribution"]), reverse=True)

        positive = [f for f in factors if f["contribution"] > 0][:top_k]
        negative = [f for f in factors if f["contribution"] < 0][:top_k]
        return {
            "base_value_log_odds": round(base_value, 4),
            "factors": factors,
            "top_risk_factors": positive,
            "protective_factors": negative,
            "check_sum": round(float(np.sum(values)) + base_value, 4),
        }

    # ------------------------------------------------------------- narrative
    @staticmethod
    def _describe(factor: dict[str, Any]) -> str:
        feature, value = factor["feature"], factor["value"]
        if feature == "NumOfProducts":
            if int(value) == 1:
                return "holds only one banking product"
            if int(value) >= 3:
                return f"holds {int(value)} products, a pattern associated with higher churn"
            return f"holds {int(value)} products"
        if feature == "IsActiveMember":
            return "is an active member" if int(value) == 1 else "is not an active member"
        if feature == "HasCrCard":
            return "holds a credit card" if int(value) == 1 else "does not hold a credit card"
        if feature == "Age":
            return f"is {int(value)} years old"
        if feature == "Tenure":
            return f"has been a customer for {int(value)} years"
        if feature == "Balance":
            return f"holds a balance of €{float(value):,.0f}"
        if feature == "CreditScore":
            return f"has a credit score of {int(value)}"
        if feature == "EstimatedSalary":
            return f"has an estimated salary of €{float(value):,.0f}"
        if feature == "Geography":
            return f"is based in {value}"
        if feature == "Gender":
            return f"is {value.lower()}"
        return f"{FEATURE_LABELS.get(feature, feature)} = {value}"

    def build_explanation(self, probability: float, factors: dict[str, Any]) -> str:
        risk = "low" if probability <= 0.3 else "medium" if probability <= 0.6 else "high"
        positives = factors["top_risk_factors"][:3]
        negatives = factors["protective_factors"][:2]
        parts = [
            f"The model estimates a {probability * 100:.1f}% churn probability ({risk} risk)."
        ]
        if positives:
            drivers = "; ".join(
                f"the customer {self._describe(f)} (+{f['contribution']:.2f} log-odds)"
                for f in positives
            )
            parts.append(f"Risk is pushed up because {drivers}.")
        if negatives:
            buffers = "; ".join(
                f"the customer {self._describe(f)} ({f['contribution']:.2f} log-odds)"
                for f in negatives
            )
            parts.append(f"Risk is partly offset because {buffers}.")
        if not positives and not negatives:
            parts.append("No single feature moves the prediction materially.")
        return " ".join(parts)

    # ---------------------------------------------------------------- status
    def status(self) -> dict[str, Any]:
        try:
            self.load()
        except ModelUnavailable as exc:
            return {
                "loaded": False,
                "version": None,
                "algorithm": None,
                "trained_at": None,
                "metrics": None,
                "feature_importance": None,
                "feature_count": 0,
                "dataset": None,
                "decision_threshold": None,
                "error": str(exc),
                "status": "unavailable",
            }
        meta = self.metadata
        metrics = meta.get("metrics", {})
        status = "healthy"
        if metrics.get("roc_auc") is not None and metrics["roc_auc"] < 0.7:
            status = "degraded"
        return {
            "loaded": True,
            "version": self._artifact.get("version"),
            "algorithm": meta.get("algorithm"),
            "trained_at": meta.get("trained_at"),
            "metrics": metrics,
            "feature_importance": meta.get("feature_importance"),
            "feature_count": len(self._artifact.get("features", [])),
            "dataset": meta.get("dataset"),
            "decision_threshold": meta.get("decision_threshold"),
            "status": status,
        }


def logit(probability: float) -> float:
    clipped = min(max(probability, 1e-9), 1 - 1e-9)
    return math.log(clipped / (1 - clipped))


def utcnow() -> datetime:
    return datetime.now(timezone.utc)
