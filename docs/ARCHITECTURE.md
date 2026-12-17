# Architecture

## Overview

BankGuard AI is a three-tier application:

1. **React SPA** — dashboard, customer workflows, prediction studio, explainability, analytics, alerts, AI chat and voice assistant.
2. **FastAPI service** — authentication, RBAC, validation, analytics aggregation, prediction orchestration, alerts, retention rules, RAG assistant and Whisper transcription.
3. **Data and AI services** — PostgreSQL for transactional records, ChromaDB for policy retrieval, Ollama/Qwen for local generation, and Joblib artifacts for the XGBoost model.

## Request flow: scoring a customer

```mermaid
sequenceDiagram
    participant U as Analyst
    participant F as React
    participant A as FastAPI
    participant P as Prediction service
    participant M as XGBoost + SHAP
    participant D as PostgreSQL

    U->>F: Submit customer or what-if
    F->>A: POST /api/predict (JWT)
    A->>A: Validate role + payload
    A->>P: run_prediction()
    P->>M: predict_proba + TreeExplainer
    M-->>P: probability, SHAP factors
    P->>P: Score, band, retention rules
    P->>D: Prediction, risk score, recommendation
    P->>D: Alerts if thresholds crossed
    P-->>A: Result + explanation
    A-->>F: PredictionResponse
    F-->>U: Gauge, factors, recommendation
```

What-if requests set `persist=false`: the model still runs and returns SHAP plus a transient recommendation, but nothing is written and no alert is created.

## Backend modules

| Module | Responsibility |
|---|---|
| `app/core/config.py` | Environment-driven settings, CORS, paths, thresholds defaults |
| `app/core/security.py` | bcrypt hashing, JWT creation/verification, role ranking |
| `app/api/deps.py` | Database session, current user, role dependencies, client IP |
| `app/api/routes/*` | Thin HTTP layer; validation and response schemas |
| `app/services/analytics.py` | SQL aggregation for KPIs and chart series |
| `app/services/prediction_service.py` | Scoring, persistence, alert creation, retention |
| `app/services/risk.py` | Score mapping, banding, runtime thresholds, severity |
| `app/services/retention.py` | Deterministic recommendations from features and SHAP |
| `app/services/alerts.py` | Alert creation, deduplication, failure recording |
| `app/ai/assistant.py` | Grounded prompt construction, fallback answers, sources |
| `app/ai/rag.py` | Document chunking, embedding cache, Chroma retrieval |
| `app/ai/ollama.py` | Ollama health and generation client |
| `app/ai/voice.py` | faster-whisper transcription with availability status |
| `app/ml/predictor.py` | Artifact loading, inference, SHAP, narrative, model status |

## Frontend modules

| Module | Responsibility |
|---|---|
| `services/api.ts` | Axios instance, JWT interceptor, typed endpoint wrappers |
| `context/AuthContext.tsx` | Session persistence, login/logout, role helpers |
| `hooks/useApi.ts` | Loading/error/reload state for GET calls |
| `components/three/Scene.tsx` | Lightweight R3F scene used on the dashboard |
| `components/charts/Charts.tsx` | Recharts wrappers for every chart type |
| `components/ui/*` | Glass cards, badges, KPI cards, gauge, skeletons, modal, pagination |
| `pages/*` | 15 routed screens, all backed by API data |
| `hooks/useVoiceAssistant.ts` | Recording, Whisper upload, browser fallback, TTS |

## Design decisions

- **Single scoring service.** Every prediction path (API, seed, tests) goes through `run_prediction`, so alerts, risk scores and retention stay consistent.
- **Thresholds in the database.** Admins can change bands without a redeploy; predictions store the thresholds used at scoring time for audit.
- **Deterministic fallback.** The assistant never fails a request because Ollama is down. It returns a grounded, clearly labelled answer from database facts and retrieved documents.
- **No fabricated analytics.** Dashboard series are SQL aggregations over stored predictions. Cohorts with no scored customers are returned as zero rather than invented.
- **Role enforcement server-side.** The UI hides actions, but every write endpoint also checks the role dependency.
- **Portable storage.** SQLite keeps local setup zero-dependency; PostgreSQL is used in Docker. Alembic makes the schema reproducible in both.
- **Synthetic-first.** The generator and seed are deterministic, so demos and tests are reproducible without personal data.

## Failure modes

| Failure | Behaviour |
|---|---|
| Model artifact missing | `/api/health` reports `model: missing`; predictions return `503` and create a `prediction_failure` alert |
| PostgreSQL unavailable | `/api/health` reports degraded; database errors return `503` without SQL details |
| Ollama offline | Chat returns `mode: fallback` with a notice; health reports `ollama.available: false` |
| Chroma unavailable | Retrieval falls back to the embedded client or returns no documents; answers say no policy was found |
| Whisper unavailable | Voice page offers browser recognition and a text fallback |
| Invalid prediction payload | `422` with field-level errors; a failure alert is recorded |

## Deployment topology

Docker Compose runs PostgreSQL, ChromaDB, Ollama, the FastAPI backend and an nginx-served React build. The backend entrypoint applies Alembic migrations before starting Uvicorn. Health checks gate startup order, and named volumes persist the database, Chroma index and Ollama models.

For production, replace the demo JWT secret, put the stack behind TLS, use managed PostgreSQL and object storage for artifacts, add rate limiting, and run the backend with multiple workers behind a load balancer.
