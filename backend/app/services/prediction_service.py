"""Orchestrates scoring, persistence, alerts and recommendations."""
from __future__ import annotations

import time
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.ml.predictor import ChurnPredictor
from app.models import (
    Customer,
    Prediction,
    RetentionRecommendation,
    RiskScore,
    User,
)
from app.services import alerts as alert_service
from app.services import retention as retention_service
from app.services.risk import Thresholds, score

FEATURE_TO_CUSTOMER = {
    "CreditScore": "credit_score",
    "Geography": "geography",
    "Gender": "gender",
    "Age": "age",
    "Tenure": "tenure",
    "Balance": "balance",
    "NumOfProducts": "num_products",
    "HasCrCard": "has_credit_card",
    "IsActiveMember": "is_active_member",
    "EstimatedSalary": "estimated_salary",
}


def features_from_customer(customer: Customer) -> dict:
    return {
        "CreditScore": customer.credit_score,
        "Geography": customer.geography,
        "Gender": customer.gender,
        "Age": customer.age,
        "Tenure": customer.tenure,
        "Balance": customer.balance,
        "NumOfProducts": customer.num_products,
        "HasCrCard": int(customer.has_credit_card),
        "IsActiveMember": int(customer.is_active_member),
        "EstimatedSalary": customer.estimated_salary,
    }


def features_from_schema(payload) -> dict:  # noqa: ANN001
    return payload.as_model_input()


def run_prediction(
    db: Session,
    predictor: ChurnPredictor,
    *,
    features: dict,
    customer: Customer | None,
    user: User | None,
    thresholds: Thresholds,
    persist: bool = True,
    source: str = "api",
    model_version_id: int | None = None,
) -> dict:
    started = time.perf_counter()
    probability = predictor.predict_proba(features)
    shap_result = predictor.explain(features)
    risk_value, level = score(probability, thresholds)
    label = int(probability >= thresholds.decision_threshold)
    explanation = predictor.build_explanation(probability, shap_result)

    recommendation = retention_service.recommend(
        features, probability, level, shap_result["top_risk_factors"]
    )
    recommendation_obj = None
    prediction = None
    risk_row = None
    previous = None

    if persist:
        if customer is not None:
            previous = (
                db.query(Prediction)
                .filter(Prediction.customer_id == customer.id)
                .order_by(Prediction.created_at.desc(), Prediction.id.desc())
                .first()
            )
        prediction = Prediction(
            customer_id=customer.id if customer else None,
            user_id=user.id if user else None,
            model_version_id=model_version_id,
            churn_probability=round(probability, 6),
            prediction=label,
            risk_score=risk_value,
            risk_level=level,
            top_factors=shap_result["top_risk_factors"],
            input_features=features,
            explanation=explanation,
            source=source,
        )
        db.add(prediction)
        db.flush()

        risk_row = RiskScore(
            customer_id=customer.id if customer else None,
            prediction_id=prediction.id,
            score=risk_value,
            level=level,
            churn_probability=round(probability, 6),
            thresholds={
                "low_max": thresholds.low_max,
                "medium_max": thresholds.medium_max,
                "alert_high": thresholds.alert_high,
                "alert_critical": thresholds.alert_critical,
                "decision_threshold": thresholds.decision_threshold,
            },
        )
        db.add(risk_row)

        recommendation_obj = RetentionRecommendation(
            customer_id=customer.id if customer else None,
            prediction_id=prediction.id,
            headline=recommendation["headline"],
            rationale=recommendation["rationale"],
            priority=recommendation["priority"],
            actions=recommendation["actions"],
            status="suggested",
        )
        db.add(recommendation_obj)

        if customer is not None:
            alert_service.alert_for_prediction(db, customer, prediction, thresholds, previous)
            alert_service.check_activity_change(db, customer)
        db.commit()
        db.refresh(prediction)
        db.refresh(recommendation_obj)
    else:
        db.rollback()

    latency_ms = round((time.perf_counter() - started) * 1000, 2)
    return {
        "prediction_id": prediction.id if prediction else None,
        "customer_id": customer.id if customer else None,
        "customer_ref": customer.customer_ref if customer else None,
        "churn_probability": round(probability, 6),
        "risk_score": risk_value,
        "risk_level": level,
        "prediction": label,
        "prediction_label": "Likely to churn" if label else "Likely to stay",
        "thresholds": {
            "low_max": thresholds.low_max,
            "medium_max": thresholds.medium_max,
            "decision_threshold": thresholds.decision_threshold,
        },
        "top_factors": shap_result["top_risk_factors"],
        "protective_factors": shap_result["protective_factors"],
        "all_factors": shap_result["factors"],
        "explanation": explanation,
        "retention": recommendation_obj
        or {
            "id": 0,
            "headline": recommendation["headline"],
            "rationale": recommendation["rationale"],
            "priority": recommendation["priority"],
            "actions": recommendation["actions"],
            "status": "advisory",
            "created_at": datetime.now(timezone.utc),
        },
        "retention_payload": recommendation,
        "model_version": predictor.version,
        "scored_at": datetime.now(timezone.utc),
        "latency_ms": latency_ms,
        "persisted": bool(prediction),
    }
