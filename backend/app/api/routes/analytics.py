"""Dashboard analytics endpoints (all values computed from the database)."""
from __future__ import annotations

from fastapi import APIRouter

from app.api.deps import DbSession, ViewerUser
from app.schemas import ChurnTrends, KpiSummary
from app.services import analytics as analytics_service
from app.services.risk import get_thresholds

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/summary", response_model=KpiSummary)
def summary(db: DbSession, user: ViewerUser) -> KpiSummary:
    return KpiSummary(**analytics_service.summary(db, get_thresholds(db)))


@router.get("/churn-trends", response_model=ChurnTrends)
def churn_trends(db: DbSession, user: ViewerUser) -> ChurnTrends:
    return ChurnTrends(**analytics_service.trends(db, get_thresholds(db)))


@router.get("/risk-distribution")
def risk_distribution(db: DbSession, user: ViewerUser) -> dict:
    data = analytics_service.trends(db, get_thresholds(db))
    thresholds = get_thresholds(db)
    return {
        "thresholds": {
            "low_max": thresholds.low_max,
            "medium_max": thresholds.medium_max,
        },
        "distribution": data["risk_distribution"],
        "churn_vs_retained": data["churn_vs_retained"],
    }


@router.get("/geography")
def geography_breakdown(db: DbSession, user: ViewerUser) -> dict:
    data = analytics_service.trends(db, get_thresholds(db))
    return {
        "by_geography": data["by_geography"],
        "avg_probability_by_geography": data["avg_probability_by_geography"],
    }
