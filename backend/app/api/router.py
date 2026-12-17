"""Aggregate API router."""
from fastapi import APIRouter

from app.api.routes import (
    alerts,
    analytics,
    auth,
    chat,
    customers,
    health,
    models,
    predictions,
    retention,
    settings,
    voice,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(analytics.router)
api_router.include_router(customers.router)
api_router.include_router(predictions.router)
api_router.include_router(alerts.router)
api_router.include_router(models.router)
api_router.include_router(retention.router)
api_router.include_router(chat.router)
api_router.include_router(voice.router)
api_router.include_router(settings.router)
