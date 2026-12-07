"""Settings, audit trail and admin overview."""
from __future__ import annotations

import math
from datetime import datetime, timezone

from fastapi import APIRouter, Query, Request
from sqlalchemy import func

from app.ai.ollama import OllamaClient
from app.api.deps import AdminUser, DbSession, ViewerUser, client_ip
from app.core.config import get_settings
from app.models import Alert, AuditLog, Customer, ModelVersion, Prediction, User
from app.schemas import AuditOut, Paginated, ThresholdSettings
from app.services.risk import get_thresholds, update_thresholds

router = APIRouter(tags=["settings"])


@router.get("/settings")
async def read_settings(db: DbSession, user: ViewerUser) -> dict:
    settings = get_settings()
    thresholds = get_thresholds(db)
    ollama = await OllamaClient().status()
    return {
        "thresholds": {
            "risk_low_max": thresholds.low_max,
            "risk_medium_max": thresholds.medium_max,
            "alert_high_risk_threshold": thresholds.alert_high,
            "alert_critical_risk_threshold": thresholds.alert_critical,
            "prediction_threshold": thresholds.decision_threshold,
        },
        "model": {"path": settings.model_path, "metadata_path": settings.model_metadata_path},
        "ai": {"ollama": ollama, "rag_enabled": settings.rag_enabled},
        "environment": settings.environment,
        "app": settings.app_name,
        "role": user.role,
    }


@router.put("/settings")
def write_settings(
    payload: ThresholdSettings,
    db: DbSession,
    admin: AdminUser,
    request: Request,
) -> dict:
    try:
        thresholds = update_thresholds(db, payload, admin.email)
    except ValueError as exc:
        from fastapi import HTTPException

        raise HTTPException(status_code=422, detail=str(exc))
    db.add(
        AuditLog(
            user_id=admin.id,
            action="settings.update",
            entity_type="app_settings",
            details=payload.model_dump(),
            ip_address=client_ip(request),
        )
    )
    db.commit()
    return {
        "thresholds": {
            "risk_low_max": thresholds.low_max,
            "risk_medium_max": thresholds.medium_max,
            "alert_high_risk_threshold": thresholds.alert_high,
            "alert_critical_risk_threshold": thresholds.alert_critical,
            "prediction_threshold": thresholds.decision_threshold,
        }
    }


@router.get("/audit-logs", response_model=Paginated[AuditOut])
def audit_logs(
    db: DbSession,
    admin: AdminUser,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    action: str | None = None,
) -> Paginated[AuditOut]:
    query = db.query(AuditLog)
    if action:
        query = query.filter(AuditLog.action == action)
    total = query.count()
    rows = (
        query.order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return Paginated[AuditOut](
        items=[AuditOut.model_validate(r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, math.ceil(total / page_size)),
    )


@router.get("/admin/stats")
def admin_stats(db: DbSession, admin: AdminUser) -> dict:
    settings = get_settings()
    active_model = (
        db.query(ModelVersion).filter(ModelVersion.is_active.is_(True)).order_by(ModelVersion.id.desc()).first()
    )
    return {
        "database": {
            "dialect": db.bind.dialect.name,
            "url_masked": settings.database_url.split("@")[-1] if "@" in settings.database_url else settings.database_url,
        },
        "counts": {
            "users": db.query(User).count(),
            "customers": db.query(Customer).count(),
            "predictions": db.query(Prediction).count(),
            "alerts": db.query(Alert).count(),
            "unread_alerts": db.query(Alert).filter(Alert.is_read.is_(False)).count(),
        },
        "roles": {
            role: db.query(func.count(User.id)).filter(User.role == role).scalar()
            for role in ("admin", "analyst", "viewer")
        },
        "active_model": {
            "version": active_model.version if active_model else None,
            "trained_at": active_model.trained_at.isoformat() if active_model and active_model.trained_at else None,
        },
        "environment": settings.environment,
        "server_time": datetime.now(timezone.utc),
    }
