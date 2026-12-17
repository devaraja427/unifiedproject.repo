"""Liveness/readiness endpoint."""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter
from sqlalchemy import text

from app.ai.ollama import OllamaClient
from app.ai.rag import get_knowledge_base
from app.api.deps import DbSession
from app.core.config import get_settings
from app.ml.predictor import ChurnPredictor
from app.schemas import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health(db: DbSession) -> HealthResponse:
    settings = get_settings()
    try:
        db.execute(text("SELECT 1"))
        database = "ok"
    except Exception as exc:  # noqa: BLE001
        database = f"error: {exc.__class__.__name__}"

    predictor = ChurnPredictor(settings.model_path, settings.model_metadata_path)
    model = "ok" if predictor.ready else "unavailable"
    ollama = await OllamaClient().status()
    ollama["rag"] = get_knowledge_base().stats()
    overall = "ok" if database == "ok" and model == "ok" else "degraded"
    return HealthResponse(
        status=overall,
        app=settings.app_name,
        version="1.0.0",
        environment=settings.environment,
        database=database,
        model=model,
        ollama=ollama,
        timestamp=datetime.now(timezone.utc),
    )
