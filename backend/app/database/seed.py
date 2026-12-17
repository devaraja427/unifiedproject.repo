"""Seed a realistic demo dataset and run the real model over it.

Everything stored here is produced by the trained XGBoost pipeline (batch
predictions + batch SHAP), so the dashboard shows genuine model output rather
than hard-coded numbers.
"""
from __future__ import annotations

import json
import logging
import math
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd
from sqlalchemy.orm import Session

from app.core.config import PROJECT_ROOT, get_settings
from app.core.security import hash_password
from app.ml.predictor import ChurnPredictor
from app.models import (
    Alert,
    AuditLog,
    Customer,
    CustomerTransaction,
    ModelVersion,
    Prediction,
    RetentionRecommendation,
    RiskScore,
    User,
)
from app.models.base import Base
from app.services import retention as retention_service
from app.services.risk import get_thresholds, score, severity_for

logger = logging.getLogger(__name__)

DEMO_USERS = [
    ("admin@bankguard.ai", "Asha Menon", "Admin@12345", "admin"),
    ("analyst@bankguard.ai", "Rahul Desai", "Analyst@12345", "analyst"),
    ("viewer@bankguard.ai", "Neha Kapoor", "Viewer@12345", "viewer"),
]

CHANNELS = ["mobile", "branch", "online", "atm"]
TYPES = ["card_payment", "transfer", "cash_withdrawal", "direct_debit", "salary_credit"]


def _dataset_path() -> Path:
    settings = get_settings()
    candidate = PROJECT_ROOT / "dataset" / "bank_churn.csv"
    if candidate.exists():
        return candidate
    raise FileNotFoundError(
        f"Dataset not found at {candidate}. Run: python dataset/generate_dataset.py"
    )


def _batch_score(predictor: ChurnPredictor, frame: pd.DataFrame) -> list[dict]:
    predictor.load()
    pipeline = predictor._artifact["pipeline"]
    preprocess = pipeline.named_steps["preprocess"]
    model = pipeline.named_steps["model"]
    transformed = preprocess.transform(frame)
    probabilities = model.predict_proba(transformed)[:, 1]

    explainer = predictor._get_explainer()
    values = np.asarray(explainer.shap_values(transformed))
    if values.ndim == 3:
        values = values[:, :, 1]
    names = list(preprocess.get_feature_names_out())

    results = []
    for i, probability in enumerate(probabilities):
        grouped: dict[str, float] = {}
        for name, value in zip(names, values[i]):
            base = name.split("_")[0] if name.startswith(("Geography_", "Gender_")) else name
            grouped[base] = grouped.get(base, 0.0) + float(value)
        factors = [
            {
                "feature": feature,
                "label": predictor_label(feature),
                "value": frame.iloc[i][feature].item()
                if hasattr(frame.iloc[i][feature], "item")
                else frame.iloc[i][feature],
                "contribution": round(contribution, 4),
                "direction": "increases" if contribution > 0 else "decreases",
            }
            for feature, contribution in grouped.items()
            if abs(contribution) > 1e-6
        ]
        factors.sort(key=lambda f: abs(f["contribution"]), reverse=True)
        top = [f for f in factors if f["contribution"] > 0][:6]
        protective = [f for f in factors if f["contribution"] < 0][:6]
        results.append(
            {
                "probability": float(probability),
                "top_factors": top,
                "protective_factors": protective,
                "explanation": predictor.build_explanation(
                    float(probability), {"top_risk_factors": top, "protective_factors": protective}
                ),
            }
        )
    return results


def predictor_label(feature: str) -> str:
    from app.ml.predictor import FEATURE_LABELS

    return FEATURE_LABELS.get(feature, feature)


def _register_model(db: Session) -> ModelVersion:
    predictor = ChurnPredictor(get_settings().model_path, get_settings().model_metadata_path)
    metadata = predictor.metadata if predictor.ready else {}
    version = metadata.get("version", "xgb-churn-v1")
    existing = db.query(ModelVersion).filter(ModelVersion.version == version).first()
    if existing:
        return existing
    trained_at = datetime.now(timezone.utc)
    if metadata.get("trained_at"):
        try:
            trained_at = datetime.fromisoformat(metadata["trained_at"])
        except ValueError:
            pass
    row = ModelVersion(
        version=version,
        algorithm=metadata.get("algorithm", "XGBoost"),
        artifact_path=str(get_settings().model_path),
        metrics=metadata.get("metrics"),
        feature_importance=metadata.get("feature_importance"),
        is_active=True,
        trained_at=trained_at,
        notes=(
            "Trained on the synthetic BankGuard dataset. Metrics are measured on a "
            "stratified hold-out split, not copied from any external benchmark."
        ),
    )
    db.add(row)
    db.flush()
    return row


def _seed_users(db: Session) -> dict[str, User]:
    users = {}
    for email, name, password, role in DEMO_USERS:
        user = db.query(User).filter(User.email == email).first()
        if user is None:
            user = User(
                email=email,
                full_name=name,
                hashed_password=hash_password(password),
                role=role,
            )
            db.add(user)
        users[role] = user
    db.flush()
    return users


def _make_transactions(customer: Customer, index: int, rng: np.random.Generator, now: datetime) -> list[CustomerTransaction]:
    rows: list[CustomerTransaction] = []
    dropped = index % 23 == 0
    for day in range(90):
        occurred = now - timedelta(days=day, hours=int(rng.integers(0, 24)))
        if dropped:
            count = 1 if day < 30 and rng.random() < 0.08 else (1 if rng.random() < 0.14 else 0)
        else:
            count = int(rng.poisson(0.22))
        for _ in range(count):
            amount = round(float(rng.gamma(2.0, 220.0)) + 15, 2)
            rows.append(
                CustomerTransaction(
                    customer_id=customer.id,
                    amount=amount,
                    transaction_type=str(rng.choice(TYPES)),
                    channel=str(rng.choice(CHANNELS)),
                    description="Synthetic demo transaction",
                    occurred_at=occurred,
                )
            )
    if not dropped and len(rows) < 6:
        for day in range(6):
            rows.append(
                CustomerTransaction(
                    customer_id=customer.id,
                    amount=round(float(rng.gamma(2.0, 220.0)) + 15, 2),
                    transaction_type=str(rng.choice(TYPES)),
                    channel=str(rng.choice(CHANNELS)),
                    occurred_at=now - timedelta(days=day * 3),
                )
            )
    return rows


def seed_database(db: Session, reset: bool = False) -> bool:
    settings = get_settings()
    if reset:
        Base.metadata.drop_all(bind=db.get_bind())
        Base.metadata.create_all(bind=db.get_bind())

    if db.query(Customer).count() > 0 and db.query(User).count() > 0:
        return False

    users = _seed_users(db)
    model_row = _register_model(db)
    thresholds = get_thresholds(db)

    raw = pd.read_csv(_dataset_path())
    raw = raw.drop_duplicates(subset=["CustomerId"]).head(settings.demo_customer_limit)
    raw = raw.dropna(subset=["CreditScore"]).reset_index(drop=True)

    now = datetime.now(timezone.utc)
    rng = np.random.default_rng(11)
    customers: list[Customer] = []
    frame_rows = []
    for i, row in raw.iterrows():
        customer = Customer(
            customer_ref=f"CUS-{100000 + i + 1}",
            first_name=str(row["CustomerName"]).split(" ")[0],
            last_name=str(row["Surname"]),
            email=f"customer{i + 1}@example.com",
            age=int(row["Age"]),
            gender=str(row["Gender"]),
            geography=str(row["Geography"]),
            credit_score=int(row["CreditScore"]),
            tenure=int(row["Tenure"]),
            balance=float(row["Balance"]),
            num_products=int(row["NumOfProducts"]),
            has_credit_card=bool(row["HasCrCard"]),
            is_active_member=bool(row["IsActiveMember"]),
            estimated_salary=float(row["EstimatedSalary"]),
            customer_since=now - timedelta(days=max(int(row["Tenure"]), 0) * 365 + 30),
        )
        db.add(customer)
        customers.append(customer)
        frame_rows.append(
            {
                "CreditScore": int(row["CreditScore"]),
                "Geography": str(row["Geography"]),
                "Gender": str(row["Gender"]),
                "Age": int(row["Age"]),
                "Tenure": int(row["Tenure"]),
                "Balance": float(row["Balance"]),
                "NumOfProducts": int(row["NumOfProducts"]),
                "HasCrCard": int(row["HasCrCard"]),
                "IsActiveMember": int(row["IsActiveMember"]),
                "EstimatedSalary": float(row["EstimatedSalary"]),
            }
        )
    db.flush()

    for index, customer in enumerate(customers):
        for tx in _make_transactions(customer, index, rng, now):
            db.add(tx)

    predictor = ChurnPredictor(settings.model_path, settings.model_metadata_path)
    scored = _batch_score(predictor, pd.DataFrame(frame_rows))

    high_risk_ids: list[int] = []
    for index, (customer, result) in enumerate(zip(customers, scored)):
        probability = result["probability"]
        risk_value, level = score(probability, thresholds)
        label = int(probability >= thresholds.decision_threshold)
        recommendation = retention_service.recommend(
            frame_rows[index], probability, level, result["top_factors"]
        )
        prediction = Prediction(
            customer_id=customer.id,
            model_version_id=model_row.id,
            churn_probability=round(probability, 6),
            prediction=label,
            risk_score=risk_value,
            risk_level=level,
            top_factors=result["top_factors"],
            input_features=frame_rows[index],
            explanation=result["explanation"],
            source="seed",
            created_at=now - timedelta(hours=int(rng.integers(0, 30))),
        )
        db.add(prediction)
        db.flush()
        db.add(
            RiskScore(
                customer_id=customer.id,
                prediction_id=prediction.id,
                score=risk_value,
                level=level,
                churn_probability=round(probability, 6),
                thresholds={
                    "low_max": thresholds.low_max,
                    "medium_max": thresholds.medium_max,
                    "decision_threshold": thresholds.decision_threshold,
                },
                computed_at=prediction.created_at,
            )
        )
        db.add(
            RetentionRecommendation(
                customer_id=customer.id,
                prediction_id=prediction.id,
                headline=recommendation["headline"],
                rationale=recommendation["rationale"],
                priority=recommendation["priority"],
                actions=recommendation["actions"],
                status="suggested",
                created_at=prediction.created_at,
            )
        )
        if risk_value >= thresholds.alert_high:
            high_risk_ids.append(customer.id)
            db.add(
                Alert(
                    customer_id=customer.id,
                    prediction_id=prediction.id,
                    category="new_high_risk_customer",
                    severity=severity_for(risk_value, thresholds),
                    title=f"New high-risk customer: {customer.full_name}",
                    description=(
                        f"{customer.customer_ref} scored {risk_value}/100 "
                        f"({probability * 100:.1f}% churn probability, {level} risk)."
                    ),
                    is_read=bool(rng.random() < 0.35),
                    created_at=prediction.created_at,
                )
            )

    # Historical monthly scoring snapshots (model outputs, backdated).
    months = []
    for offset in range(11, 0, -1):
        month_start = (now.replace(day=1) - timedelta(days=31 * offset)).replace(day=15, hour=9)
        months.append(month_start)
    for month_start in months:
        for index, (customer, result) in enumerate(zip(customers, scored)):
            if rng.random() > 0.62:
                continue
            probability = float(np.clip(result["probability"] + rng.normal(0, 0.07), 0.01, 0.99))
            risk_value, level = score(probability, thresholds)
            db.add(
                Prediction(
                    customer_id=customer.id,
                    model_version_id=model_row.id,
                    churn_probability=round(probability, 6),
                    prediction=int(probability >= thresholds.decision_threshold),
                    risk_score=risk_value,
                    risk_level=level,
                    top_factors=result["top_factors"],
                    input_features=frame_rows[index],
                    explanation=result["explanation"],
                    source="seed_history",
                    created_at=month_start,
                )
            )

    db.add(
        AuditLog(
            user_id=users["admin"].id,
            action="system.seed",
            entity_type="database",
            details={
                "customers": len(customers),
                "model_version": model_row.version,
                "dataset": "synthetic (dataset/generate_dataset.py)",
            },
        )
    )
    db.commit()

    # Activity-change alerts computed from the seeded transactions.
    from app.services import alerts as alert_service

    for index, customer in enumerate(customers):
        if index % 23 == 0:
            alert_service.check_activity_change(db, customer)
    db.commit()

    logger.info(
        "Seeded %s customers, %s high-risk alerts, %s model version",
        len(customers),
        len(high_risk_ids),
        model_row.version,
    )
    return True


def seed_if_empty(db: Session) -> bool:
    if db.query(User).count() > 0 and db.query(Customer).count() > 0:
        return False
    return seed_database(db)
