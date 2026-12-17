"""Alert generation and monitoring checks."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import Alert, Customer, CustomerTransaction, Prediction
from app.services.risk import Thresholds, severity_for


def create_alert(
    db: Session,
    *,
    category: str,
    severity: str,
    title: str,
    description: str,
    customer_id: int | None = None,
    prediction_id: int | None = None,
    commit: bool = True,
) -> Alert:
    alert = Alert(
        customer_id=customer_id,
        prediction_id=prediction_id,
        category=category,
        severity=severity,
        title=title,
        description=description,
    )
    db.add(alert)
    if commit:
        db.commit()
        db.refresh(alert)
    return alert


def alert_for_prediction(
    db: Session,
    customer: Customer,
    prediction: Prediction,
    thresholds: Thresholds,
    previous: Prediction | None = None,
) -> Alert | None:
    """Create a high-risk alert when a score crosses the configured threshold."""
    if prediction.risk_score < thresholds.alert_high:
        return None
    newly_high = previous is None or previous.risk_score < thresholds.alert_high
    material_increase = previous is not None and prediction.risk_score >= previous.risk_score + 5
    if not newly_high and not material_increase:
        return None
    severity = severity_for(prediction.risk_score, thresholds)
    if newly_high:
        title = f"New high-risk customer: {customer.full_name}"
        category = "new_high_risk_customer"
    else:
        title = f"Churn risk increased for {customer.full_name}"
        category = "high_churn_probability"
    delta = (
        f" Previous score {previous.risk_score}." if previous is not None else ""
    )
    return create_alert(
        db,
        category=category,
        severity=severity,
        title=title,
        description=(
            f"{customer.customer_ref} scored {prediction.risk_score}/100 "
            f"({prediction.churn_probability * 100:.1f}% churn probability, "
            f"{prediction.risk_level} risk).{delta}"
        ),
        customer_id=customer.id,
        prediction_id=prediction.id,
        commit=False,
    )


def check_activity_change(db: Session, customer: Customer) -> Alert | None:
    """Flag a sharp drop in transaction activity over the last 30 days."""
    now = datetime.now(timezone.utc)
    recent_start = now - timedelta(days=30)
    baseline_start = now - timedelta(days=60)
    recent = (
        db.query(func.count(CustomerTransaction.id), func.coalesce(func.sum(CustomerTransaction.amount), 0))
        .filter(
            CustomerTransaction.customer_id == customer.id,
            CustomerTransaction.occurred_at >= recent_start,
        )
        .one()
    )
    baseline = (
        db.query(func.count(CustomerTransaction.id), func.coalesce(func.sum(CustomerTransaction.amount), 0))
        .filter(
            CustomerTransaction.customer_id == customer.id,
            CustomerTransaction.occurred_at >= baseline_start,
            CustomerTransaction.occurred_at < recent_start,
        )
        .one()
    )
    recent_count, recent_amount = int(recent[0]), float(recent[1])
    baseline_count, baseline_amount = int(baseline[0]), float(baseline[1])
    if baseline_count < 3:
        return None
    drop = 1 - (recent_count / baseline_count)
    if drop < 0.5:
        return None
    return create_alert(
        db,
        category="sudden_activity_change",
        severity="warning",
        title=f"Activity drop detected for {customer.full_name}",
        description=(
            f"Transaction count fell {drop * 100:.0f}% in the last 30 days "
            f"({recent_count} vs {baseline_count}), spend €{recent_amount:,.0f} vs €{baseline_amount:,.0f}."
        ),
        customer_id=customer.id,
        commit=False,
    )


def check_model_degradation(db: Session, status: dict) -> Alert | None:
    """Create one open alert per day when the model is missing or weak."""
    metrics = status.get("metrics") or {}
    reason = None
    if not status.get("loaded"):
        reason = "The churn model artifact is not loaded."
    elif metrics.get("roc_auc") is not None and metrics["roc_auc"] < 0.7:
        reason = f"Hold-out ROC-AUC is {metrics['roc_auc']}, below the 0.70 guardrail."
    if reason is None:
        return None
    since = datetime.now(timezone.utc) - timedelta(hours=24)
    existing = (
        db.query(Alert)
        .filter(Alert.category == "model_degradation", Alert.created_at >= since)
        .first()
    )
    if existing:
        return None
    return create_alert(
        db,
        category="model_degradation",
        severity="high",
        title="Model performance guardrail triggered",
        description=reason,
        commit=False,
    )


def record_failed_prediction(db: Session, error: str, user_email: str | None) -> Alert:
    recent = (
        db.query(Alert)
        .filter(
            Alert.category == "failed_prediction",
            Alert.created_at >= datetime.now(timezone.utc) - timedelta(minutes=10),
        )
        .count()
    )
    return create_alert(
        db,
        category="failed_prediction",
        severity="warning" if recent < 3 else "high",
        title="Prediction request failed",
        description=f"Request by {user_email or 'anonymous'} failed: {error[:400]}",
    )
