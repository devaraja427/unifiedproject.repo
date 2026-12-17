"""BankGuard AI FastAPI application."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.api.router import api_router
from app.core.config import get_settings
from app.database.init_db import create_tables
from app.database.seed import seed_if_empty
from app.database.session import SessionLocal
from app.services import alerts as alert_service

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("bankguard")

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    create_tables()
    if settings.seed_demo_data:
        try:
            with SessionLocal() as db:
                if seed_if_empty(db):
                    logger.info("Demo database seeded")
                from app.api.routes.predictions import get_predictor

                status = get_predictor().status()
                alert = alert_service.check_model_degradation(db, status)
                db.commit()
                if alert:
                    logger.warning("Model guardrail alert created: %s", alert.title)
        except Exception:  # noqa: BLE001 - startup must not crash on seeding issues
            logger.exception("Demo seeding failed; the API will still start")
    yield


app = FastAPI(
    title="BankGuard AI",
    description=(
        "Predictive modelling and risk scoring for bank customer churn. "
        "XGBoost + SHAP + PostgreSQL with a grounded AI assistant."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
    expose_headers=["Content-Disposition"],
)


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={
            "detail": "Request validation failed",
            "errors": [
                {"loc": err.get("loc"), "msg": err.get("msg"), "type": err.get("type")}
                for err in exc.errors()
            ],
        },
    )


@app.exception_handler(SQLAlchemyError)
async def database_handler(request: Request, exc: SQLAlchemyError) -> JSONResponse:
    logger.exception("Database error on %s", request.url.path)
    return JSONResponse(status_code=503, content={"detail": "Database operation failed"})


@app.exception_handler(Exception)
async def unhandled_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled error on %s", request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


app.include_router(api_router, prefix=settings.api_prefix)


@app.get("/")
def root() -> dict:
    return {
        "app": settings.app_name,
        "version": "1.0.0",
        "docs": "/docs",
        "api": settings.api_prefix,
        "time": datetime.now(timezone.utc).isoformat(),
    }
