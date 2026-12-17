"""Risk scoring engine and runtime-configurable thresholds."""
from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import AppSetting
from app.schemas import ThresholdSettings

SETTING_KEYS = (
    "risk_low_max",
    "risk_medium_max",
    "alert_high_risk_threshold",
    "alert_critical_risk_threshold",
    "prediction_threshold",
)


@dataclass(frozen=True)
class Thresholds:
    low_max: int
    medium_max: int
    alert_high: int
    alert_critical: int
    decision_threshold: float

    def as_schema(self) -> dict:
        return {
            "low_max": self.low_max,
            "medium_max": self.medium_max,
            "decision_threshold": self.decision_threshold,
        }


def _defaults() -> Thresholds:
    s = get_settings()
    return Thresholds(
        low_max=s.risk_low_max,
        medium_max=s.risk_medium_max,
        alert_high=s.alert_high_risk_threshold,
        alert_critical=s.alert_critical_risk_threshold,
        decision_threshold=s.prediction_threshold,
    )


def get_thresholds(db: Session) -> Thresholds:
    defaults = _defaults()
    rows = {r.key: r.value for r in db.query(AppSetting).filter(AppSetting.key.in_(SETTING_KEYS)).all()}
    try:
        return Thresholds(
            low_max=int(rows.get("risk_low_max", defaults.low_max)),
            medium_max=int(rows.get("risk_medium_max", defaults.medium_max)),
            alert_high=int(rows.get("alert_high_risk_threshold", defaults.alert_high)),
            alert_critical=int(rows.get("alert_critical_risk_threshold", defaults.alert_critical)),
            decision_threshold=float(rows.get("prediction_threshold", defaults.decision_threshold)),
        )
    except (TypeError, ValueError):
        # Corrupt override rows must never take the scoring engine down.
        return defaults


def update_thresholds(db: Session, payload: ThresholdSettings, updated_by: str) -> Thresholds:
    if payload.alert_critical_risk_threshold < payload.alert_high_risk_threshold:
        raise ValueError("alert_critical_risk_threshold must be >= alert_high_risk_threshold")
    if payload.risk_medium_max <= payload.risk_low_max:
        raise ValueError("risk_medium_max must be greater than risk_low_max")
    values = {
        "risk_low_max": payload.risk_low_max,
        "risk_medium_max": payload.risk_medium_max,
        "alert_high_risk_threshold": payload.alert_high_risk_threshold,
        "alert_critical_risk_threshold": payload.alert_critical_risk_threshold,
        "prediction_threshold": payload.prediction_threshold,
    }
    for key, value in values.items():
        row = db.get(AppSetting, key)
        if row is None:
            db.add(AppSetting(key=key, value=str(value), updated_by=updated_by))
        else:
            row.value = str(value)
            row.updated_by = updated_by
    db.commit()
    return get_thresholds(db)


def score(probability: float, thresholds: Thresholds) -> tuple[int, str]:
    """Map a calibrated probability to a 0-100 score and a risk band."""
    probability = min(max(probability, 0.0), 1.0)
    value = int(round(probability * 100))
    if value <= thresholds.low_max:
        level = "low"
    elif value <= thresholds.medium_max:
        level = "medium"
    else:
        level = "high"
    return value, level


def severity_for(value: int, thresholds: Thresholds) -> str:
    if value >= thresholds.alert_critical:
        return "critical"
    if value >= thresholds.alert_high:
        return "high"
    if value > thresholds.medium_max:
        return "warning"
    return "info"
