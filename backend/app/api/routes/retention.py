"""Retention recommendation endpoint."""
from __future__ import annotations

from datetime import datetime, timezone

import math

from fastapi import APIRouter, HTTPException, Query, Request

from app.api.deps import AnalystUser, DbSession, ViewerUser, client_ip
from app.api.routes.predictions import get_predictor
from app.models import AuditLog, Customer, Prediction, RetentionRecommendation
from app.schemas import Paginated, RetentionRequest, RetentionResponse
from app.services import retention as retention_service
from app.services.prediction_service import features_from_customer, features_from_schema
from app.services.risk import get_thresholds, score

router = APIRouter(prefix="/retention", tags=["retention"])


@router.post("/recommend", response_model=RetentionResponse)
def recommend(
    payload: RetentionRequest,
    db: DbSession,
    user: AnalystUser,
    request: Request,
) -> RetentionResponse:
    if payload.customer_id is None and payload.features is None:
        raise HTTPException(status_code=422, detail="Provide customer_id or features")

    customer = None
    probability = payload.churn_probability
    if payload.customer_id is not None:
        customer = db.get(Customer, payload.customer_id)
        if customer is None:
            raise HTTPException(status_code=404, detail="Customer not found")
        features = features_from_customer(customer)
        if probability is None:
            latest = (
                db.query(Prediction)
                .filter(Prediction.customer_id == customer.id)
                .order_by(Prediction.created_at.desc())
                .first()
            )
            probability = latest.churn_probability if latest else get_predictor().predict_proba(features)
    else:
        features = features_from_schema(payload.features)
        if probability is None:
            probability = get_predictor().predict_proba(features)

    predictor = get_predictor()
    shap_result = predictor.explain(features)
    thresholds = get_thresholds(db)
    _, level = score(probability, thresholds)
    result = retention_service.recommend(features, probability, level, shap_result["top_risk_factors"])

    db.add(
        AuditLog(
            user_id=user.id,
            action="retention.recommend",
            entity_type="customer" if customer else "what_if",
            entity_id=str(customer.id) if customer else None,
            details={"risk_level": level, "actions": result["actions"]},
            ip_address=client_ip(request),
        )
    )
    db.commit()

    return RetentionResponse(
        customer_id=customer.id if customer else None,
        churn_probability=round(float(probability), 6),
        risk_level=level,
        headline=result["headline"],
        rationale=result["rationale"],
        priority=result["priority"],
        actions=result["actions"],
        drivers=shap_result["top_risk_factors"],
        generated_by="rules+model",
        created_at=datetime.now(timezone.utc),
    )


@router.get("/recommendations", response_model=Paginated[dict])
def list_recommendations(
    db: DbSession,
    user: ViewerUser,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    priority: str | None = Query(default=None, pattern="^(low|medium|high)$"),
    status: str | None = None,
) -> Paginated[dict]:
    query = db.query(RetentionRecommendation)
    if priority:
        query = query.filter(RetentionRecommendation.priority == priority)
    if status:
        query = query.filter(RetentionRecommendation.status == status)
    total = query.count()
    rows = (
        query.order_by(RetentionRecommendation.created_at.desc(), RetentionRecommendation.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    customer_ids = {r.customer_id for r in rows if r.customer_id}
    customers = {
        c.id: c for c in db.query(Customer).filter(Customer.id.in_(customer_ids)).all()
    } if customer_ids else {}
    items = []
    for row in rows:
        customer = customers.get(row.customer_id)
        items.append(
            {
                "id": row.id,
                "customer_id": row.customer_id,
                "customer_ref": customer.customer_ref if customer else None,
                "customer_name": customer.full_name if customer else None,
                "risk_level": (db.get(Prediction, row.prediction_id).risk_level
                               if row.prediction_id and db.get(Prediction, row.prediction_id) else None),
                "headline": row.headline,
                "rationale": row.rationale,
                "priority": row.priority,
                "actions": row.actions or [],
                "status": row.status,
                "created_at": row.created_at,
            }
        )
    return Paginated[dict](
        items=items, total=total, page=page, page_size=page_size,
        pages=max(1, math.ceil(total / page_size)),
    )
