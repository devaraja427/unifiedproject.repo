"""Pydantic request/response schemas."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

T = TypeVar("T")

RiskLevel = Literal["low", "medium", "high"]
Role = Literal["admin", "analyst", "viewer"]


# --------------------------------------------------------------------------- #
# Auth
# --------------------------------------------------------------------------- #
class UserBase(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)


class UserCreate(UserBase):
    password: str = Field(min_length=8, max_length=128)
    role: Role = "viewer"


class RegisterRequest(UserCreate):
    """Self-service registration is restricted to viewer accounts."""

    role: Literal["viewer"] = "viewer"


class UserOut(UserBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    role: Role
    is_active: bool
    created_at: datetime
    last_login_at: datetime | None = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut


class RoleUpdate(BaseModel):
    role: Role


# --------------------------------------------------------------------------- #
# Customers
# --------------------------------------------------------------------------- #
class CustomerFeatures(BaseModel):
    credit_score: int = Field(ge=300, le=900)
    geography: Literal["France", "Germany", "Spain"]
    gender: Literal["Male", "Female"]
    age: int = Field(ge=18, le=100)
    tenure: int = Field(ge=0, le=50)
    balance: float = Field(ge=0, le=5_000_000)
    num_products: int = Field(ge=1, le=4)
    has_credit_card: bool = True
    is_active_member: bool = True
    estimated_salary: float = Field(ge=0, le=5_000_000)

    def as_model_input(self) -> dict[str, Any]:
        return {
            "CreditScore": self.credit_score,
            "Geography": self.geography,
            "Gender": self.gender,
            "Age": self.age,
            "Tenure": self.tenure,
            "Balance": self.balance,
            "NumOfProducts": self.num_products,
            "HasCrCard": int(self.has_credit_card),
            "IsActiveMember": int(self.is_active_member),
            "EstimatedSalary": self.estimated_salary,
        }


class CustomerCreate(CustomerFeatures):
    first_name: str = Field(min_length=1, max_length=120)
    last_name: str = Field(min_length=1, max_length=120)
    email: EmailStr | None = None


class CustomerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    customer_ref: str
    first_name: str
    last_name: str
    full_name: str
    email: str | None
    age: int
    gender: str
    geography: str
    credit_score: int
    tenure: int
    balance: float
    num_products: int
    has_credit_card: bool
    is_active_member: bool
    estimated_salary: float
    created_at: datetime
    churn_probability: float | None = None
    risk_score: int | None = None
    risk_level: RiskLevel | None = None
    last_predicted_at: datetime | None = None


class CustomerDetail(CustomerOut):
    transactions: list["TransactionOut"] = []
    prediction_history: list["PredictionOut"] = []
    recommendations: list["RetentionOut"] = []


class TransactionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    amount: float
    transaction_type: str
    channel: str
    description: str | None
    occurred_at: datetime


class Paginated(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int
    pages: int


# --------------------------------------------------------------------------- #
# Predictions / SHAP / risk
# --------------------------------------------------------------------------- #
class ShapFactor(BaseModel):
    feature: str
    label: str
    value: Any
    contribution: float
    direction: Literal["increases", "decreases"]


class ThresholdInfo(BaseModel):
    low_max: int
    medium_max: int
    decision_threshold: float


class RetentionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    headline: str
    rationale: str
    priority: str
    actions: list[str] | None = None
    status: str
    created_at: datetime


class PredictionRequest(BaseModel):
    """Predict for an existing customer, or score a what-if profile."""

    customer_id: int | None = Field(default=None, description="Existing customer primary key")
    features: CustomerFeatures | None = None
    persist: bool = True

    @field_validator("features")
    @classmethod
    def _one_of(cls, value, info):  # noqa: ANN001
        return value

    def model_post_init(self, __context) -> None:  # noqa: ANN001
        if self.customer_id is None and self.features is None:
            raise ValueError("Provide either customer_id or features")


class PredictionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    customer_id: int | None
    churn_probability: float
    prediction: int
    risk_score: int
    risk_level: RiskLevel
    top_factors: list[dict] | None = None
    explanation: str | None = None
    created_at: datetime


class PredictionResponse(BaseModel):
    prediction_id: int | None
    customer_id: int | None
    customer_ref: str | None = None
    churn_probability: float
    risk_score: int
    risk_level: RiskLevel
    prediction: int
    prediction_label: str
    thresholds: ThresholdInfo
    top_factors: list[ShapFactor]
    protective_factors: list[ShapFactor]
    explanation: str
    retention: RetentionOut | None
    model_version: str
    scored_at: datetime
    latency_ms: float
    persisted: bool


# --------------------------------------------------------------------------- #
# Alerts
# --------------------------------------------------------------------------- #
class AlertOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    customer_id: int | None
    customer_ref: str | None = None
    prediction_id: int | None
    category: str
    severity: Literal["info", "warning", "high", "critical"]
    title: str
    description: str
    is_read: bool
    acknowledged_by: str | None
    created_at: datetime


class AlertUpdate(BaseModel):
    is_read: bool = True


# --------------------------------------------------------------------------- #
# Analytics
# --------------------------------------------------------------------------- #
class KpiSummary(BaseModel):
    total_customers: int
    active_customers: int
    predicted_churn_customers: int
    high_risk_customers: int
    avg_churn_probability: float
    retention_rate: float
    medium_risk_customers: int = 0
    low_risk_customers: int = 0
    total_balance_at_risk: float = 0.0
    unread_alerts: int = 0
    as_of: datetime


class TrendPoint(BaseModel):
    period: str
    churn_rate: float
    avg_probability: float
    high_risk: int
    scored: int


class Bucket(BaseModel):
    label: str
    total: int
    churned: int
    churn_rate: float
    avg_probability: float


class ChurnTrends(BaseModel):
    monthly: list[TrendPoint]
    churn_vs_retained: dict[str, int]
    by_geography: list[Bucket]
    by_age_group: list[Bucket]
    by_gender: list[Bucket]
    by_balance_band: list[Bucket]
    by_tenure: list[Bucket]
    risk_distribution: list[Bucket]
    avg_probability_by_geography: list[dict[str, Any]] = []


# --------------------------------------------------------------------------- #
# Chat / voice
# --------------------------------------------------------------------------- #
class SourceRef(BaseModel):
    title: str
    kind: Literal["document", "data"]
    reference: str
    snippet: str | None = None


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    session_id: str | None = Field(default=None, max_length=64)
    language: Literal["en", "hi", "kn"] = "en"


class ChatResponse(BaseModel):
    session_id: str
    answer: str
    mode: Literal["ollama", "fallback"]
    model: str
    sources: list[SourceRef]
    language: str
    created_at: datetime


class ChatMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    session_id: str
    role: str
    content: str
    language: str
    sources: list | None
    mode: str | None
    created_at: datetime


class TranscribeResponse(BaseModel):
    transcript: str | None
    language: str
    engine: str
    available: bool
    detail: str


class VoiceChatRequest(ChatRequest):
    pass


# --------------------------------------------------------------------------- #
# Retention / model / admin
# --------------------------------------------------------------------------- #
class RetentionRequest(BaseModel):
    customer_id: int | None = None
    features: CustomerFeatures | None = None
    churn_probability: float | None = Field(default=None, ge=0, le=1)


class RetentionResponse(BaseModel):
    customer_id: int | None
    churn_probability: float | None
    risk_level: RiskLevel | None
    headline: str
    rationale: str
    priority: str
    actions: list[str]
    drivers: list[ShapFactor]
    generated_by: Literal["rules", "rules+model"]
    created_at: datetime


class ModelStatus(BaseModel):
    loaded: bool
    version: str | None
    algorithm: str | None
    trained_at: str | None
    metrics: dict[str, Any] | None
    feature_importance: list[dict] | None
    feature_count: int
    dataset: dict[str, Any] | None
    decision_threshold: float | None
    db_active_version: str | None = None
    avg_latency_ms: float | None = None
    predictions_last_24h: int = 0
    status: Literal["healthy", "degraded", "unavailable"] = "healthy"


class HealthResponse(BaseModel):
    status: str
    app: str
    version: str
    environment: str
    database: str
    model: str
    ollama: dict[str, Any]
    timestamp: datetime


class ThresholdSettings(BaseModel):
    risk_low_max: int = Field(ge=1, le=98)
    risk_medium_max: int = Field(ge=2, le=99)
    alert_high_risk_threshold: int = Field(ge=1, le=100)
    alert_critical_risk_threshold: int = Field(ge=1, le=100)
    prediction_threshold: float = Field(ge=0.01, le=0.99)

    @field_validator("risk_medium_max")
    @classmethod
    def _ordered(cls, value: int, info):  # noqa: ANN001
        low = info.data.get("risk_low_max")
        if low is not None and value <= low:
            raise ValueError("risk_medium_max must be greater than risk_low_max")
        return value


class AuditOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int | None
    action: str
    entity_type: str
    entity_id: str | None
    details: dict | None
    ip_address: str | None
    created_at: datetime


CustomerDetail.model_rebuild()
