"""Aggregations for the dashboard and analytics pages (dialect-agnostic)."""
from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone
from typing import Any, Iterable

from sqlalchemy.orm import Session

from app.models import Alert, Customer, Prediction
from app.services.risk import Thresholds

AGE_BANDS = [(18, 29, "18-29"), (30, 39, "30-39"), (40, 49, "40-49"), (50, 59, "50-59"), (60, 120, "60+")]
BALANCE_BANDS = [
    (0, 0.01, "Zero balance"),
    (0.01, 50_000, "< €50k"),
    (50_000, 100_000, "€50k-€100k"),
    (100_000, 150_000, "€100k-€150k"),
    (150_000, 10**9, "€150k+"),
]
TENURE_BANDS = [(0, 2, "0-2 years"), (3, 5, "3-5 years"), (6, 8, "6-8 years"), (9, 50, "9+ years")]


def latest_predictions(db: Session, customer_ids: Iterable[int] | None = None) -> dict[int, Prediction]:
    """Newest prediction per customer (single query, portable across dialects)."""
    query = db.query(Prediction).filter(Prediction.customer_id.isnot(None))
    if customer_ids is not None:
        ids = list(customer_ids)
        if not ids:
            return {}
        query = query.filter(Prediction.customer_id.in_(ids))
    rows = query.order_by(Prediction.created_at.desc(), Prediction.id.desc()).all()
    latest: dict[int, Prediction] = {}
    for row in rows:
        latest.setdefault(row.customer_id, row)
    return latest


def _band(value: float, bands: list[tuple[float, float, str]]) -> str:
    for low, high, label in bands:
        if low <= value < high:
            return label
    return bands[-1][2]


def _bucket_rows(rows: list[tuple[str, Prediction]]) -> list[dict[str, Any]]:
    grouped: dict[str, list[Prediction]] = defaultdict(list)
    for label, prediction in rows:
        grouped[label].append(prediction)
    out = []
    for label, preds in grouped.items():
        churned = sum(1 for p in preds if p.prediction == 1)
        out.append(
            {
                "label": label,
                "total": len(preds),
                "churned": churned,
                "churn_rate": round(churned / len(preds), 4) if preds else 0.0,
                "avg_probability": round(sum(p.churn_probability for p in preds) / len(preds), 4)
                if preds
                else 0.0,
            }
        )
    return sorted(out, key=lambda r: r["label"])


def summary(db: Session, thresholds: Thresholds) -> dict[str, Any]:
    total = db.query(Customer).count()
    active = db.query(Customer).filter(Customer.is_active_member.is_(True)).count()
    latest = latest_predictions(db)
    probs = [p.churn_probability for p in latest.values()]
    high = sum(1 for p in latest.values() if p.risk_level == "high")
    medium = sum(1 for p in latest.values() if p.risk_level == "medium")
    low = sum(1 for p in latest.values() if p.risk_level == "low")
    predicted_churn = sum(1 for p in latest.values() if p.churn_probability >= thresholds.decision_threshold)

    high_ids = [cid for cid, p in latest.items() if p.risk_level == "high"]
    balance_at_risk = 0.0
    if high_ids:
        rows = db.query(Customer.balance).filter(Customer.id.in_(high_ids)).all()
        balance_at_risk = sum(float(r[0]) for r in rows)

    scored = len(latest)
    retention_rate = round(100 * (1 - predicted_churn / scored), 2) if scored else 0.0
    return {
        "total_customers": total,
        "active_customers": active,
        "predicted_churn_customers": predicted_churn,
        "high_risk_customers": high,
        "medium_risk_customers": medium,
        "low_risk_customers": low,
        "avg_churn_probability": round(sum(probs) / len(probs), 4) if probs else 0.0,
        "retention_rate": retention_rate,
        "total_balance_at_risk": round(balance_at_risk, 2),
        "unread_alerts": db.query(Alert).filter(Alert.is_read.is_(False)).count(),
        "as_of": datetime.now(timezone.utc),
    }


def trends(db: Session, thresholds: Thresholds) -> dict[str, Any]:
    customers = db.query(Customer).all()
    latest = latest_predictions(db)
    by_geo: list[tuple[str, Prediction]] = []
    by_age: list[tuple[str, Prediction]] = []
    by_gender: list[tuple[str, Prediction]] = []
    by_balance: list[tuple[str, Prediction]] = []
    by_tenure: list[tuple[str, Prediction]] = []
    by_risk: list[tuple[str, Prediction]] = []
    for c in customers:
        p = latest.get(c.id)
        if not p:
            continue
        by_geo.append((c.geography, p))
        by_age.append((_band(c.age, AGE_BANDS), p))
        by_gender.append((c.gender, p))
        by_balance.append((_band(c.balance, BALANCE_BANDS), p))
        by_tenure.append((_band(c.tenure, TENURE_BANDS), p))
        by_risk.append((p.risk_level.capitalize(), p))

    churned = sum(1 for p in latest.values() if p.prediction == 1)
    scored = len(latest)

    monthly: dict[str, dict[str, float]] = defaultdict(
        lambda: {"scored": 0, "high_risk": 0, "prob_sum": 0.0, "churn": 0}
    )
    for p in db.query(Prediction).filter(Prediction.created_at.isnot(None)).all():
        period = p.created_at.strftime("%Y-%m")
        bucket = monthly[period]
        bucket["scored"] += 1
        bucket["high_risk"] += 1 if p.risk_level == "high" else 0
        bucket["prob_sum"] += p.churn_probability
        bucket["churn"] += p.prediction
    monthly_rows = [
        {
            "period": period,
            "churn_rate": round(v["churn"] / v["scored"], 4) if v["scored"] else 0.0,
            "avg_probability": round(v["prob_sum"] / v["scored"], 4) if v["scored"] else 0.0,
            "high_risk": int(v["high_risk"]),
            "scored": int(v["scored"]),
        }
        for period, v in sorted(monthly.items())[-12:]
    ]

    geo_prob: dict[str, list[float]] = defaultdict(list)
    for label, p in by_geo:
        geo_prob[label].append(p.churn_probability)
    avg_by_geo = [
        {"label": label, "avg_probability": round(sum(v) / len(v), 4), "customers": len(v)}
        for label, v in sorted(geo_prob.items())
    ]

    return {
        "monthly": monthly_rows,
        "churn_vs_retained": {
            "churned": churned,
            "retained": max(scored - churned, 0),
            "unscored": max(len(customers) - scored, 0),
        },
        "by_geography": _bucket_rows(by_geo),
        "by_age_group": _bucket_rows(by_age),
        "by_gender": _bucket_rows(by_gender),
        "by_balance_band": _bucket_rows(by_balance),
        "by_tenure": _bucket_rows(by_tenure),
        "risk_distribution": _bucket_rows(by_risk),
        "avg_probability_by_geography": avg_by_geo,
    }
