"""Application configuration loaded from environment variables."""
from __future__ import annotations

import secrets
from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(PROJECT_ROOT / ".env", PROJECT_ROOT / "backend" / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "BankGuard AI"
    environment: str = "development"
    api_prefix: str = "/api"

    # Database: PostgreSQL in Docker, SQLite is the zero-dependency local default.
    database_url: str = f"sqlite:///{PROJECT_ROOT / 'bankguard.db'}"

    jwt_secret: str = Field(default_factory=lambda: secrets.token_urlsafe(32))
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 480
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:12000,http://localhost:12001"

    # Risk bands are inclusive upper bounds on a 0-100 score.
    risk_low_max: int = 30
    risk_medium_max: int = 60
    alert_high_risk_threshold: int = 61
    alert_critical_risk_threshold: int = 85
    prediction_threshold: float = 0.3

    model_path: str = str(PROJECT_ROOT / "models" / "xgb_churn_model.joblib")
    model_metadata_path: str = str(PROJECT_ROOT / "models" / "model_metadata.json")

    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "qwen2.5:7b"
    ollama_timeout: float = 60.0
    rag_enabled: bool = True
    chroma_dir: str = str(PROJECT_ROOT / "chroma_data")
    knowledge_dir: str = str(PROJECT_ROOT / "docs" / "knowledge")
    whisper_model: str = "tiny"

    seed_demo_data: bool = True
    demo_customer_limit: int = 480

    @field_validator("database_url")
    @classmethod
    def _normalise_postgres(cls, value: str) -> str:
        if value.startswith("postgres://"):
            return value.replace("postgres://", "postgresql+psycopg://", 1)
        if value.startswith("postgresql://"):
            return value.replace("postgresql://", "postgresql+psycopg://", 1)
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment.lower() in {"production", "prod"}


@lru_cache
def get_settings() -> Settings:
    return Settings()
