# API reference

Base URL: `http://localhost:8000/api` (Docker: `http://localhost:8000/api`, frontend proxy: `/api`).

Interactive OpenAPI: `/docs` · ReDoc: `/redoc` · Schema: `/openapi.json`.

## Authentication

All endpoints except `GET /health`, `POST /auth/register` and `POST /auth/login` require a bearer token:

```
Authorization: Bearer <access_token>
```

### Login

```bash
curl -s -X POST http://localhost:8000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"analyst@bankguard.ai","password":"Analyst@12345"}'
```

```json
{
  "access_token": "eyJhbGciOi...",
  "token_type": "bearer",
  "expires_in": 28800,
  "user": {
    "id": 2,
    "email": "analyst@bankguard.ai",
    "full_name": "Asha Analyst",
    "role": "analyst",
    "is_active": true,
    "created_at": "2026-01-01T09:00:00Z",
    "last_login_at": "2026-01-02T10:00:00Z"
  }
}
```

### Register

Creates a **viewer** account only. Administrators create analysts/admins via `POST /auth/users`.

```bash
curl -s -X POST http://localhost:8000/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"new@bankguard.ai","password":"Viewer@12345","full_name":"New Viewer"}'
```

Duplicate emails return `409`.

## Roles

| Capability | Viewer | Analyst | Admin |
|---|---|---|---|
| Read dashboards, customers, predictions, alerts, models, chats | yes | yes | yes |
| Create customers, score predictions, generate recommendations, acknowledge alerts | no | yes | yes |
| Change thresholds, manage users, run guardrail checks, read audit logs | no | no | yes |

Forbidden requests return `403`.

## Error format

```json
{"detail": "Request validation failed", "errors": [{"loc": ["body", "features", "age"], "msg": "Input should be less than or equal to 110", "type": "less_than_equal"}]}
```

| Status | Meaning |
|---|---|
| 400 | Invalid business request |
| 401 | Missing/expired token or bad credentials |
| 403 | Role not permitted |
| 404 | Entity not found |
| 409 | Duplicate account |
| 413 | Audio upload too large |
| 415 | Unsupported audio type |
| 422 | Validation error |
| 503 | Database unavailable / model missing |
| 500 | Unexpected error (generic message; details logged) |

## Pagination

List endpoints accept `page` (1-based) and `page_size` (1–100) and return:

```json
{"items": [], "total": 479, "page": 1, "page_size": 20, "pages": 24}
```

## Health

`GET /health` — public.

```json
{
  "status": "ok",
  "app": "BankGuard AI",
  "version": "1.0.0",
  "database": "ok",
  "model": "ok",
  "ollama": {
    "available": false,
    "model": "qwen2.5:7b",
    "model_present": false,
    "base_url": "http://localhost:11434",
    "rag": {"enabled": true, "backend": "chromadb", "documents": 5}
  }
}
```

## Analytics

### `GET /analytics/summary`

```json
{
  "total_customers": 479,
  "active_customers": 247,
  "predicted_churn_customers": 92,
  "high_risk_customers": 28,
  "medium_risk_customers": 64,
  "low_risk_customers": 387,
  "avg_churn_probability": 0.237,
  "retention_rate": 80.8,
  "total_balance_at_risk": 4212000.0,
  "thresholds": {"low_max": 30, "medium_max": 60, "decision_threshold": 0.27}
}
```

### `GET /analytics/churn-trends`

Returns `monthly`, `by_geography`, `by_age_group`, `by_gender`, `by_balance_band`, `by_tenure`, `risk_distribution`, `churn_vs_retained` and `avg_probability_by_geography`. Each bucket has `label`, `total`, `churned`, `churn_rate` and `avg_probability`.

### `GET /analytics/risk-distribution` · `GET /analytics/geography`

Convenience subsets of the trend payload.

## Customers

### `GET /customers`

Query parameters: `q`, `risk_level` (`low|medium|high`), `geography`, `is_active`, `min_balance`, `max_balance`, `page`, `page_size`, `sort_by`, `sort_dir` (`asc|desc`).

```bash
curl -s "http://localhost:8000/api/customers?risk_level=high&sort_by=risk_score&sort_dir=desc&page=1&page_size=20" \
  -H "Authorization: Bearer $TOKEN"
```

Each item includes profile fields plus the latest `churn_probability`, `risk_score`, `risk_level` and `predicted_at`.

### `GET /customers/{id}`

Returns the customer, recent transactions, prediction history and latest risk information. `404` if missing.

### `POST /customers` — analyst

```json
{
  "first_name": "Nova", "last_name": "Test", "age": 36, "gender": "Female",
  "geography": "France", "credit_score": 700, "tenure": 4, "balance": 50000,
  "num_products": 2, "has_credit_card": true, "is_active_member": true,
  "estimated_salary": 70000
}
```

### `GET /customers/export`

Streams a CSV of the filtered portfolio (`text/csv`, attachment).

## Predictions

### `POST /predict` — analyst

Existing customer:

```json
{"customer_id": 42, "persist": true}
```

What-if (never persisted):

```json
{
  "features": {
    "credit_score": 520, "geography": "Germany", "gender": "Female", "age": 57,
    "tenure": 1, "balance": 145000, "num_products": 1, "has_credit_card": false,
    "is_active_member": false, "estimated_salary": 62000
  },
  "persist": false
}
```

Response:

```json
{
  "prediction_id": 128,
  "customer_id": 42,
  "customer_ref": "CUS-00042",
  "churn_probability": 0.9142,
  "risk_score": 91,
  "risk_level": "high",
  "prediction": 1,
  "prediction_label": "Likely to churn",
  "thresholds": {"low_max": 30, "medium_max": 60, "decision_threshold": 0.27},
  "top_factors": [
    {"feature": "NumOfProducts", "label": "Products held", "value": 1, "contribution": 0.84, "direction": "increases"}
  ],
  "protective_factors": [],
  "explanation": "The model estimates a 91.4% churn probability (high risk). Risk is pushed up because ...",
  "retention": {
    "id": 55, "headline": "Urgent retention intervention",
    "rationale": "Model churn probability is 91.4% (high risk). ...",
    "priority": "high", "actions": ["Re-engagement outreach"], "status": "open",
    "created_at": "2026-01-02T10:05:00Z"
  },
  "model_version": "xgb-churn-v1",
  "scored_at": "2026-01-02T10:05:00Z",
  "latency_ms": 18.4,
  "persisted": true
}
```

Validation errors return `422`; a missing model returns `503` and records a `prediction_failure` alert.

### `GET /predictions` · `GET /predictions/{id}` · `GET /predictions/stats/overview`

History is paginated and filterable by `customer_id`, `risk_level`, `from_date`, `to_date`. Stats returns totals, 24-hour volume, scored customers and average probability.

## Alerts

### `GET /alerts`

Filters: `severity` (`critical|high|warning|info`), `category`, `is_read`, `customer_id`, `page`, `page_size`.

### `PATCH /alerts/{id}` — analyst

```json
{"is_read": true}
```

### `POST /alerts/read-all` — analyst

Marks all unread alerts as read and returns `{"updated": 12}`.

## Models

| Endpoint | Returns |
|---|---|
| `GET /models/status` | loaded flag, version, algorithm, trained_at, metrics (ROC/PR curves, confusion matrix), feature importance, dataset metadata, average latency |
| `GET /models/versions` | registry rows |
| `GET /models/shap-global` | global SHAP ranking and sample size |
| `POST /models/check` (admin) | guardrail check; creates a degradation alert when unhealthy |

## Retention

### `POST /retention/recommend` — analyst

```json
{"customer_id": 42}
```

or a what-if body with `features`. Returns headline, rationale, priority, action list, SHAP drivers and `generated_by`.

### `GET /retention/recommendations`

Paginated list with customer reference, priority and status.

## Chat

### `POST /chat`

```json
{"message": "Which customers have the highest churn probability?", "language": "en", "session_id": null}
```

`language` is `en`, `hi` or `kn`. Response:

```json
{
  "session_id": "8c1f...",
  "answer": "There are 28 high-risk customers out of 479 ...",
  "mode": "fallback",
  "model": "deterministic-grounded",
  "sources": [
    {"title": "Dashboard KPI snapshot", "kind": "data", "reference": "GET /api/analytics/summary", "snippet": "479 customers, 28 high risk ..."}
  ],
  "language": "en",
  "created_at": "2026-01-02T10:10:00Z"
}
```

`mode` is `ollama` when Qwen answered, `fallback` when the deterministic grounded answer was used.

### `GET /chat/history?session_id=...` · `GET /chat/sessions`

History is scoped to the authenticated user.

## Voice

### `GET /voice/status`

```json
{"available": true, "engine": "faster-whisper", "model": "tiny", "detail": "Whisper transcription is available."}
```

### `POST /voice/transcribe`

Multipart form: `file` (webm/wav/mp3/ogg/mp4, ≤15 MB) and `language` (`en|hi|kn|auto`). Returns `{"text": "...", "language": "en", "engine": "..."}`.

## Settings and administration

| Endpoint | Role | Notes |
|---|---|---|
| `GET /settings` | any | Thresholds, model paths, Ollama/RAG status, environment, role |
| `PUT /settings` | admin | Body: `risk_low_max`, `risk_medium_max`, `alert_high_risk_threshold`, `alert_critical_risk_threshold`, `prediction_threshold` |
| `GET /audit-logs` | admin | Paginated, optional `action` filter |
| `GET /admin/stats` | admin | Counts, roles, database dialect, active model, server time |

Threshold validation: `risk_medium_max > risk_low_max` and `alert_critical_risk_threshold >= alert_high_risk_threshold`, otherwise `422`.
