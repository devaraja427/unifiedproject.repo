"""Model monitoring endpoints."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import json
from pathlib import Path

from fastapi import APIRouter, HTTPException
from sqlalchemy import func

from app.api.deps import AdminUser, DbSession, ViewerUser
from app.models import ModelVersion, Prediction
from app.schemas import ModelStatus
from app.api.routes.predictions import get_predictor
from app.core.config import get_settings
from app.services import alerts as alert_service

router = APIRouter(prefix="/models", tags=["models"])


@router.get("/status", response_model=ModelStatus)
def model_status(db: DbSession, user: ViewerUser) -> ModelStatus:
    status = get_predictor().status()
    active = (
        db.query(ModelVersion).filter(ModelVersion.is_active.is_(True)).order_by(ModelVersion.id.desc()).first()
    )
    since = datetime.now(timezone.utc) - timedelta(hours=24)
    last_24h = db.query(Prediction).filter(Prediction.created_at >= since).count()
    latency = (
        db.query(func.avg(ModelVersion.avg_latency_ms)).filter(ModelVersion.is_active.is_(True)).scalar()
    )
    payload = ModelStatus(**{k: v for k, v in status.items() if k != "error"})
    payload.db_active_version = active.version if active else None
    payload.predictions_last_24h = last_24h
    payload.avg_latency_ms = round(float(latency), 2) if latency else None
    return payload


@router.post("/check")
def run_guardrail_check(db: DbSession, admin: AdminUser) -> dict:
    status = get_predictor().status()
    alert = alert_service.check_model_degradation(db, status)
    db.commit()
    return {
        "status": status.get("status"),
        "alert_created": bool(alert),
        "alert_id": alert.id if alert else None,
    }


@router.get("/versions")
def model_versions(db: DbSession, user: ViewerUser) -> list[dict]:
    rows = db.query(ModelVersion).order_by(ModelVersion.id.desc()).all()
    return [
        {
            "id": row.id,
            "version": row.version,
            "algorithm": row.algorithm,
            "metrics": row.metrics,
            "is_active": row.is_active,
            "trained_at": row.trained_at,
            "notes": row.notes,
        }
        for row in rows
    ]


@router.get("/shap-global")
def global_shap(user: ViewerUser) -> dict:
    """Global SHAP ranking produced by training/explain.py."""
    path = Path(get_settings().model_metadata_path).parent / "global_shap.json"
    if not path.exists():
        raise HTTPException(
            status_code=404,
            detail="Global SHAP report not found. Run: python training/explain.py",
        )
    return json.loads(path.read_text())
