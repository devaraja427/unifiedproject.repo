"""Customer management endpoints: search, filters, sorting, CSV export."""
from __future__ import annotations

import csv
import io
import math
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import String, and_, cast, func, or_
from sqlalchemy.orm import Session

from app.api.deps import AnalystUser, DbSession, ViewerUser, client_ip
from app.models import AuditLog, Customer, CustomerTransaction, Prediction, RetentionRecommendation
from app.schemas import (
    CustomerCreate,
    CustomerDetail,
    CustomerOut,
    Paginated,
    PredictionOut,
    RetentionOut,
    TransactionOut,
)

router = APIRouter(prefix="/customers", tags=["customers"])

SORTABLE = {
    "id": Customer.id,
    "name": Customer.first_name,
    "age": Customer.age,
    "balance": Customer.balance,
    "credit_score": Customer.credit_score,
    "tenure": Customer.tenure,
    "created_at": Customer.created_at,
}


def latest_prediction_subquery(db: Session):
    row_number = (
        func.row_number()
        .over(
            partition_by=Prediction.customer_id,
            order_by=(Prediction.created_at.desc(), Prediction.id.desc()),
        )
        .label("rn")
    )
    return (
        db.query(
            Prediction.customer_id.label("customer_id"),
            Prediction.id.label("prediction_id"),
            Prediction.churn_probability.label("churn_probability"),
            Prediction.risk_score.label("risk_score"),
            Prediction.risk_level.label("risk_level"),
            Prediction.created_at.label("predicted_at"),
            row_number,
        )
        .filter(Prediction.customer_id.isnot(None))
        .subquery()
    )


def _build_query(
    db: Session,
    *,
    q: str | None,
    geography: str | None,
    gender: str | None,
    risk_level: str | None,
    active_only: bool | None,
    min_probability: float | None,
    max_probability: float | None,
    sort_by: str,
    sort_dir: str,
):
    latest = latest_prediction_subquery(db)
    query = (
        db.query(
            Customer,
            latest.c.churn_probability,
            latest.c.risk_score,
            latest.c.risk_level,
            latest.c.predicted_at,
        )
        .outerjoin(latest, and_(latest.c.customer_id == Customer.id, latest.c.rn == 1))
    )
    if q:
        pattern = f"%{q.strip().lower()}%"
        query = query.filter(
            or_(
                func.lower(Customer.first_name).like(pattern),
                func.lower(Customer.last_name).like(pattern),
                func.lower(Customer.customer_ref).like(pattern),
                cast(Customer.id, String).like(pattern),
            )
        )
    if geography:
        query = query.filter(Customer.geography == geography)
    if gender:
        query = query.filter(Customer.gender == gender)
    if active_only is not None:
        query = query.filter(Customer.is_active_member.is_(active_only))
    if risk_level:
        query = query.filter(latest.c.risk_level == risk_level)
    if min_probability is not None:
        query = query.filter(latest.c.churn_probability >= min_probability)
    if max_probability is not None:
        query = query.filter(latest.c.churn_probability <= max_probability)

    prediction_columns = {
        "churn_probability": latest.c.churn_probability,
        "risk_score": latest.c.risk_score,
    }
    column = prediction_columns.get(sort_by, SORTABLE.get(sort_by, Customer.id))
    direction = column.asc() if sort_dir.lower() == "asc" else column.desc()
    return query.order_by(direction.nullslast(), Customer.id.asc()), latest


def _to_customer_out(customer: Customer, churn, risk, level, predicted_at) -> CustomerOut:
    out = CustomerOut.model_validate(customer)
    out.churn_probability = round(float(churn), 6) if churn is not None else None
    out.risk_score = int(risk) if risk is not None else None
    out.risk_level = level
    out.last_predicted_at = predicted_at
    return out


@router.get("", response_model=Paginated[CustomerOut])
def list_customers(
    db: DbSession,
    user: ViewerUser,
    q: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    sort_by: str = Query(default="id"),
    sort_dir: str = Query(default="asc", pattern="^(asc|desc)$"),
    geography: str | None = None,
    gender: str | None = None,
    risk_level: str | None = Query(default=None, pattern="^(low|medium|high)$"),
    active_only: bool | None = None,
    min_probability: float | None = Query(default=None, ge=0, le=1),
    max_probability: float | None = Query(default=None, ge=0, le=1),
) -> Paginated[CustomerOut]:
    query, _ = _build_query(
        db,
        q=q,
        geography=geography,
        gender=gender,
        risk_level=risk_level,
        active_only=active_only,
        min_probability=min_probability,
        max_probability=max_probability,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )
    total = query.count()
    rows = query.offset((page - 1) * page_size).limit(page_size).all()
    items = [_to_customer_out(*row) for row in rows]
    return Paginated[CustomerOut](
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, math.ceil(total / page_size)),
    )


@router.get("/export")
def export_csv(
    db: DbSession,
    user: ViewerUser,
    q: str | None = None,
    geography: str | None = None,
    gender: str | None = None,
    risk_level: str | None = Query(default=None, pattern="^(low|medium|high)$"),
) -> StreamingResponse:
    query, _ = _build_query(
        db,
        q=q,
        geography=geography,
        gender=gender,
        risk_level=risk_level,
        active_only=None,
        min_probability=None,
        max_probability=None,
        sort_by="churn_probability",
        sort_dir="desc",
    )
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "customer_id",
            "customer_ref",
            "name",
            "age",
            "gender",
            "geography",
            "credit_score",
            "tenure",
            "balance",
            "num_products",
            "is_active_member",
            "estimated_salary",
            "churn_probability",
            "risk_score",
            "risk_level",
        ]
    )
    for customer, churn, risk, level, _ in query.limit(5000).all():
        writer.writerow(
            [
                customer.id,
                customer.customer_ref,
                customer.full_name,
                customer.age,
                customer.gender,
                customer.geography,
                customer.credit_score,
                customer.tenure,
                f"{customer.balance:.2f}",
                customer.num_products,
                int(customer.is_active_member),
                f"{customer.estimated_salary:.2f}",
                f"{churn:.4f}" if churn is not None else "",
                risk if risk is not None else "",
                level or "",
            ]
        )
    buffer.seek(0)
    filename = f"bankguard-customers-{datetime.now(timezone.utc):%Y%m%d-%H%M}.csv"
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{customer_id}", response_model=CustomerDetail)
def get_customer(customer_id: int, db: DbSession, user: ViewerUser) -> CustomerDetail:
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise HTTPException(status_code=404, detail="Customer not found")
    latest = (
        db.query(Prediction)
        .filter(Prediction.customer_id == customer.id)
        .order_by(Prediction.created_at.desc(), Prediction.id.desc())
        .first()
    )
    detail = CustomerDetail.model_validate(customer)
    detail.churn_probability = latest.churn_probability if latest else None
    detail.risk_score = latest.risk_score if latest else None
    detail.risk_level = latest.risk_level if latest else None
    detail.last_predicted_at = latest.created_at if latest else None
    detail.transactions = [
        TransactionOut.model_validate(t)
        for t in db.query(CustomerTransaction)
        .filter(CustomerTransaction.customer_id == customer.id)
        .order_by(CustomerTransaction.occurred_at.desc())
        .limit(25)
        .all()
    ]
    detail.prediction_history = [
        PredictionOut.model_validate(p)
        for p in db.query(Prediction)
        .filter(Prediction.customer_id == customer.id)
        .order_by(Prediction.created_at.desc())
        .limit(20)
        .all()
    ]
    detail.recommendations = [
        RetentionOut.model_validate(r)
        for r in db.query(RetentionRecommendation)
        .filter(RetentionRecommendation.customer_id == customer.id)
        .order_by(RetentionRecommendation.created_at.desc())
        .limit(10)
        .all()
    ]
    return detail


@router.post("", response_model=CustomerOut, status_code=201)
def create_customer(
    payload: CustomerCreate,
    db: DbSession,
    user: AnalystUser,
    request: Request,
) -> CustomerOut:
    sequence = db.query(func.count(Customer.id)).scalar() or 0
    customer = Customer(
        customer_ref=f"CUS-{100000 + sequence + 1}",
        first_name=payload.first_name,
        last_name=payload.last_name,
        email=str(payload.email) if payload.email else None,
        age=payload.age,
        gender=payload.gender,
        geography=payload.geography,
        credit_score=payload.credit_score,
        tenure=payload.tenure,
        balance=payload.balance,
        num_products=payload.num_products,
        has_credit_card=payload.has_credit_card,
        is_active_member=payload.is_active_member,
        estimated_salary=payload.estimated_salary,
    )
    db.add(customer)
    db.flush()
    db.add(
        AuditLog(
            user_id=user.id,
            action="customer.create",
            entity_type="customer",
            entity_id=str(customer.id),
            details={"customer_ref": customer.customer_ref},
            ip_address=client_ip(request),
        )
    )
    db.commit()
    db.refresh(customer)
    return _to_customer_out(customer, None, None, None, None)
