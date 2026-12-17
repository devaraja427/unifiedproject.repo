"""Alert centre endpoints."""
from __future__ import annotations

import math

from fastapi import APIRouter, HTTPException, Query, Request
from sqlalchemy.orm import Session

from app.api.deps import AnalystUser, DbSession, ViewerUser, client_ip
from app.models import Alert, AuditLog, Customer
from app.schemas import AlertOut, AlertUpdate, Paginated

router = APIRouter(prefix="/alerts", tags=["alerts"])


def _to_out(alert: Alert, customer: Customer | None) -> AlertOut:
    out = AlertOut.model_validate(alert)
    out.customer_ref = customer.customer_ref if customer else None
    return out


@router.get("", response_model=Paginated[AlertOut])
def list_alerts(
    db: DbSession,
    user: ViewerUser,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    category: str | None = None,
    severity: str | None = Query(default=None, pattern="^(info|warning|high|critical)$"),
    is_read: bool | None = None,
    customer_id: int | None = None,
) -> Paginated[AlertOut]:
    query = db.query(Alert)
    if category:
        query = query.filter(Alert.category == category)
    if severity:
        query = query.filter(Alert.severity == severity)
    if is_read is not None:
        query = query.filter(Alert.is_read.is_(is_read))
    if customer_id is not None:
        query = query.filter(Alert.customer_id == customer_id)
    total = query.count()
    alerts = (
        query.order_by(Alert.created_at.desc(), Alert.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    customer_ids = {a.customer_id for a in alerts if a.customer_id}
    customers = {
        c.id: c for c in db.query(Customer).filter(Customer.id.in_(customer_ids)).all()
    } if customer_ids else {}
    return Paginated[AlertOut](
        items=[_to_out(a, customers.get(a.customer_id)) for a in alerts],
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, math.ceil(total / page_size)),
    )


@router.patch("/{alert_id}", response_model=AlertOut)
def update_alert(
    alert_id: int,
    payload: AlertUpdate,
    db: DbSession,
    user: AnalystUser,
    request: Request,
) -> AlertOut:
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.is_read = payload.is_read
    alert.acknowledged_by = user.email if payload.is_read else None
    db.add(
        AuditLog(
            user_id=user.id,
            action="alert.update",
            entity_type="alert",
            entity_id=str(alert.id),
            details={"is_read": payload.is_read},
            ip_address=client_ip(request),
        )
    )
    db.commit()
    db.refresh(alert)
    customer = db.get(Customer, alert.customer_id) if alert.customer_id else None
    return _to_out(alert, customer)


@router.post("/read-all")
def mark_all_read(db: DbSession, user: AnalystUser) -> dict:
    count = db.query(Alert).filter(Alert.is_read.is_(False)).update(
        {"is_read": True, "acknowledged_by": user.email}
    )
    db.add(
        AuditLog(
            user_id=user.id,
            action="alert.read_all",
            entity_type="alert",
            details={"updated": count},
        )
    )
    db.commit()
    return {"updated": count}
