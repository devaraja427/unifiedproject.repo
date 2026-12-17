"""Churn prediction endpoints (XGBoost + SHAP + risk scoring)."""
from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Query, Request
from sqlalchemy import and_, func
from sqlalchemy.orm import Session

from app.api.deps import AnalystUser, DbSession, ViewerUser, client_ip
from app.core.config import get_settings
from app.ml.predictor import ChurnPredictor, ModelUnavailable
from app.models import AuditLog, Customer, ModelVersion, Prediction
from app.schemas import Paginated, PredictionOut, PredictionRequest, PredictionResponse
from app.services import alerts as alert_service
from app.services import analytics as analytics_service
from app.services.prediction_service import features_from_customer, features_from_schema, run_prediction
from app.services.risk import get_thresholds

router = APIRouter(tags=["predictions"])

_predictor: ChurnPredictor | None = None


def get_predictor() -> ChurnPredictor:
    global _predictor
    if _predictor is None:
        settings = get_settings()
        _predictor = ChurnPredictor(settings.model_path, settings.model_metadata_path)
    return _predictor


def _active_model_version(db: Session) -> ModelVersion | None:
    return db.query(ModelVersion).filter(ModelVersion.is_active.is_(True)).order_by(ModelVersion.id.desc()).first()


@router.post("/predict", response_model=PredictionResponse)
def predict(
    payload: PredictionRequest,
    db: DbSession,
    user: AnalystUser,
    request: Request,
) -> PredictionResponse:
    predictor = get_predictor()
    customer: Customer | None = None
    try:
        if payload.customer_id is not None:
            customer = db.get(Customer, payload.customer_id)
            if customer is None:
                raise HTTPException(status_code=404, detail="Customer not found")
            features = features_from_customer(customer)
        else:
            if payload.features is None:
                raise HTTPException(status_code=422, detail="features are required for a what-if score")
            features = features_from_schema(payload.features)

        thresholds = get_thresholds(db)
        model_version = _active_model_version(db)
        result = run_prediction(
            db,
            predictor,
            features=features,
            customer=customer,
            user=user,
            thresholds=thresholds,
            persist=payload.persist,
            source="api",
            model_version_id=model_version.id if model_version else None,
        )
        if payload.persist:
            db.add(
                AuditLog(
                    user_id=user.id,
                    action="prediction.create",
                    entity_type="prediction",
                    entity_id=str(result["prediction_id"]),
                    details={
                        "customer_id": customer.id if customer else None,
                        "churn_probability": result["churn_probability"],
                        "risk_level": result["risk_level"],
                    },
                    ip_address=client_ip(request),
                )
            )
            db.commit()
        return PredictionResponse(**{k: v for k, v in result.items() if k not in {"all_factors", "retention_payload"}})
    except HTTPException:
        raise
    except ModelUnavailable as exc:
        alert_service.record_failed_prediction(db, f"model unavailable: {exc}", user.email)
        raise HTTPException(status_code=503, detail=str(exc))
    except ValueError as exc:
        alert_service.record_failed_prediction(db, str(exc), user.email)
        raise HTTPException(status_code=422, detail=str(exc))
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        alert_service.record_failed_prediction(db, f"{exc.__class__.__name__}: {exc}", user.email)
        raise HTTPException(status_code=500, detail="Prediction failed; the error was logged as an alert")


@router.get("/predictions", response_model=Paginated[PredictionOut])
def list_predictions(
    db: DbSession,
    user: ViewerUser,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    customer_id: int | None = None,
    risk_level: str | None = Query(default=None, pattern="^(low|medium|high)$"),
    min_probability: float | None = Query(default=None, ge=0, le=1),
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> Paginated[PredictionOut]:
    query = db.query(Prediction)
    if customer_id is not None:
        query = query.filter(Prediction.customer_id == customer_id)
    if risk_level:
        query = query.filter(Prediction.risk_level == risk_level)
    if min_probability is not None:
        query = query.filter(Prediction.churn_probability >= min_probability)
    if date_from:
        query = query.filter(Prediction.created_at >= date_from)
    if date_to:
        query = query.filter(Prediction.created_at <= date_to)
    total = query.count()
    rows = (
        query.order_by(Prediction.created_at.desc(), Prediction.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return Paginated[PredictionOut](
        items=[PredictionOut.model_validate(p) for p in rows],
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, math.ceil(total / page_size)),
    )


@router.get("/predictions/stats/overview")
def prediction_stats(db: DbSession, user: ViewerUser) -> dict:
    total = db.query(Prediction).count()
    since = datetime.now(timezone.utc) - timedelta(days=1)
    last_24h = db.query(Prediction).filter(Prediction.created_at >= since).count()
    avg = db.query(func.avg(Prediction.churn_probability)).scalar() or 0
    latest = analytics_service.latest_predictions(db)
    return {
        "total_predictions": total,
        "predictions_last_24h": last_24h,
        "avg_churn_probability": round(float(avg), 4),
        "customers_scored": len(latest),
    }


@router.get("/predictions/{prediction_id}")
def get_prediction(prediction_id: int, db: DbSession, user: ViewerUser) -> dict:
    prediction = db.get(Prediction, prediction_id)
    if prediction is None:
        raise HTTPException(status_code=404, detail="Prediction not found")
    customer = db.get(Customer, prediction.customer_id) if prediction.customer_id else None
    return {
        "prediction": PredictionOut.model_validate(prediction).model_dump(),
        "customer_ref": customer.customer_ref if customer else None,
        "customer_name": customer.full_name if customer else None,
        "input_features": prediction.input_features,
        "risk_score": prediction.risk_score,
        "risk_level": prediction.risk_level,
        "explanation": prediction.explanation,
        "top_factors": prediction.top_factors,
    }


