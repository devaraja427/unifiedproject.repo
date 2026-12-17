# BankGuard AI

**Predictive modelling and risk scoring for bank customer churn.**

BankGuard AI is a full-stack, production-style banking retention platform. It scores customers with a trained XGBoost model, turns the calibrated churn probability into a 0–100 risk score, explains every prediction with SHAP, recommends retention actions, and lets analysts interrogate the portfolio through a grounded AI assistant with an English/Hindi/Kannada voice interface.

> All customer data in the demo is **synthetic**. No real customer records are included, and the application never sends offers or changes accounts automatically.

![Dashboard](docs/screenshots/dashboard.png)

---

## Table of contents

1. [Problem statement](#problem-statement)
2. [Objectives](#objectives)
3. [Features](#features)
4. [Architecture](#architecture)
5. [Technology stack](#technology-stack)
6. [Repository structure](#repository-structure)
7. [Quick start with Docker](#quick-start-with-docker)
8. [Local development](#local-development)
9. [Demo accounts](#demo-accounts)
10. [Dataset](#dataset)
11. [Machine learning workflow](#machine-learning-workflow)
12. [Model performance](#model-performance)
13. [Risk scoring engine](#risk-scoring-engine)
14. [Explainability with SHAP](#explainability-with-shap)
15. [AI assistant, RAG and voice](#ai-assistant-rag-and-voice)
16. [Alerts and monitoring](#alerts-and-monitoring)
17. [API reference](#api-reference)
18. [Database schema](#database-schema)
19. [Security](#security)
20. [Testing](#testing)
21. [Docker services](#docker-services)
22. [Windows commands](#windows-commands)
23. [Troubleshooting](#troubleshooting)
24. [Limitations and future improvements](#limitations-and-future-improvements)

---

## Problem statement

Retail banks lose revenue when customers close accounts or become inactive. Churn is driven by a combination of product depth, engagement, tenure, balance and demographics, and the signals are hidden across operational systems. Retention teams need three things at the moment of contact:

1. **Who is at risk** — a ranked, explainable risk score.
2. **Why** — the factors that moved the model, not generic advice.
3. **What to do** — a policy-compliant next best action.

BankGuard AI provides all three, with a dashboard for portfolio monitoring and an audit trail for governance.

## Objectives

- Predict churn with a real XGBoost classifier trained on banking features.
- Convert probabilities into configurable 0–100 risk bands and alerts.
- Explain individual and global predictions with SHAP.
- Recommend retention actions grounded in the model output and approved policy.
- Store customers, predictions, risk scores, alerts, recommendations, chats and audits in PostgreSQL.
- Provide a premium, responsive 3D dashboard with real API data.
- Offer a local AI assistant (Ollama + Qwen + ChromaDB RAG) with multilingual voice input.
- Ship with tests, Docker Compose and honest model reporting.

## Features

### Dashboard and analytics
- Six KPI cards: total customers, active customers, predicted churn, high risk, average churn probability, retention rate.
- Churn vs retained, monthly trend, geography, age, gender, balance band, tenure and risk distribution charts.
- All values come from `/api/analytics/*`; there are no hardcoded chart values.
- Animated 3D hero scene, glassmorphism cards, responsive layouts and loading skeletons.

### Customer management
- Search, filters (risk, geography, active status), sorting, pagination and CSV export.
- Customer profile with prediction history, transactions, SHAP drivers and retention actions.
- Analyst-only customer creation.

### Churn prediction and risk scoring
- Existing-customer scoring and what-if scenarios.
- Calibrated probability, 0–100 score, low/medium/high band and decision threshold.
- Configurable bands and alert thresholds stored in the database.
- What-if scores are never persisted and never raise alerts.

### Explainability
- Per-customer SHAP contributions, positive/negative factors and a generated narrative.
- Global mean-absolute SHAP ranking and XGBoost gain importance.
- Honest caveat: SHAP explains model behaviour, not causation.

### Retention recommendations
- Deterministic, rules-plus-model engine driven by features and positive SHAP drivers.
- Advisory only; human approval is required before any customer contact.

### AI assistant
- Local Qwen through Ollama using LangChain's ChatOllama adapter, with grounded prompts and ChromaDB retrieval.
- Answers cite dashboard data and approved policy documents.
- Deterministic grounded fallback when Ollama is offline, clearly labelled in the UI.
- Voice assistant with Whisper server transcription or the browser recogniser, plus browser text-to-speech.

### Alerts and model monitoring
- High churn probability, newly high-risk, material activity change, model degradation and failed prediction alerts.
- Severity, read state, filters and customer links.
- ROC/PR curves, confusion matrix, feature importance, dataset metadata, model registry and guardrail checks.

### Security
- JWT bearer authentication, bcrypt password hashing, admin/analyst/viewer RBAC.
- Input validation, CORS allow-list, generic error responses, audit logging.
- No credentials in frontend code; `.env` is ignored by git.

## Screenshots

Captured from the running application with the seeded synthetic portfolio.

| | |
|---|---|
| ![Login](docs/screenshots/login.png) | ![Dashboard](docs/screenshots/dashboard.png) |
| Login | Executive dashboard |
| ![Customers](docs/screenshots/customers.png) | ![Customer profile](docs/screenshots/customer-profile.png) |
| Customer management | Customer risk profile |
| ![Prediction](docs/screenshots/prediction.png) | ![Explainability](docs/screenshots/explainability.png) |
| Churn prediction and SHAP | Explainability |
| ![Analytics](docs/screenshots/analytics.png) | ![Assistant](docs/screenshots/assistant.png) |
| Portfolio analytics | Grounded AI assistant |
| ![Voice](docs/screenshots/voice.png) | ![Alerts](docs/screenshots/alerts.png) |
| Multilingual voice assistant | Alerts center |
| ![Model monitoring](docs/screenshots/model-monitoring.png) | ![Settings](docs/screenshots/settings.png) |
| Model monitoring | Settings |

Mobile layout:

![Mobile dashboard](docs/screenshots/dashboard-mobile.png)

## Architecture


```mermaid
flowchart LR
    subgraph Browser
        UI[React + Vite + Tailwind<br/>Three.js / R3F / Recharts]
        MIC[Microphone + TTS]
    end

    subgraph API[FastAPI backend]
        AUTH[Auth and RBAC]
        CUST[Customers and analytics]
        PRED[Prediction service]
        ALERT[Alerts and audit]
        CHAT[Assistant and RAG]
        VOICE[Whisper transcription]
    end

    subgraph ML
        XGB[(XGBoost pipeline<br/>joblib)]
        SHAP[SHAP TreeExplainer]
    end

    subgraph Data
        PG[(PostgreSQL)]
        CHROMA[(ChromaDB)]
        DOCS[Approved policy docs]
    end

    OLLAMA[Ollama and Qwen]

    UI -->|REST /api| API
    MIC --> VOICE
    AUTH --> PG
    CUST --> PG
    PRED --> XGB
    PRED --> SHAP
    PRED --> PG
    ALERT --> PG
    CHAT --> PG
    CHAT --> CHROMA
    DOCS --> CHROMA
    CHAT --> OLLAMA
    VOICE --> CHAT
```

**Scoring flow:** customer features → Pydantic validation → XGBoost calibrated probability → 0–100 risk score → band and alert evaluation → SHAP factors → retention rules → PostgreSQL → dashboard.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, TypeScript, Tailwind CSS, Three.js, React Three Fiber, Framer Motion, Recharts, Lucide, Axios |
| Backend | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PostgreSQL 16 (SQLite for local/tests) |
| ML | Pandas, NumPy, scikit-learn, XGBoost, SHAP, Joblib |
| AI | Ollama, Qwen 2.5, LangChain, ChromaDB retrieval, faster-whisper, browser SpeechSynthesis |
| Ops | Docker, Docker Compose, nginx, health checks, persistent volumes |
| Testing | pytest + FastAPI TestClient (47 tests), Vitest + Testing Library (10 tests) |

## Repository structure

```
bankguard-ai/
├── backend/
│   ├── app/
│   │   ├── api/routes/        # health, auth, analytics, customers, predictions,
│   │   │                      # alerts, models, retention, chat, voice, settings
│   │   ├── ai/                # ollama client, rag, assistant, whisper voice
│   │   ├── core/              # config, security
│   │   ├── database/          # session, init_db, seed
│   │   ├── ml/                # predictor, features
│   │   ├── models/            # SQLAlchemy models
│   │   ├── schemas/           # Pydantic schemas
│   │   ├── services/          # prediction, risk, alerts, analytics, retention
│   │   └── main.py
│   ├── migrations/            # Alembic environment + initial schema
│   ├── tests/                 # 47 backend tests
│   ├── Dockerfile
│   ├── docker-entrypoint.sh
│   ├── requirements.txt
│   └── requirements-dev.txt
├── frontend/
│   ├── src/
│   │   ├── components/        # ui, charts, layout, three, forms
│   │   ├── context/           # auth, toasts
│   │   ├── hooks/             # useApi, useVoiceAssistant
│   │   ├── pages/             # 15 pages
│   │   ├── services/          # Axios API client
│   │   ├── utils/
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
├── dataset/
│   ├── bank_churn.csv         # generated synthetic dataset (12,000 rows)
│   └── generate_dataset.py
├── training/
│   ├── train.py
│   ├── evaluate.py
│   └── explain.py
├── models/
│   ├── xgb_churn_model.joblib
│   ├── model_metadata.json
│   ├── evaluation_report.json
│   └── global_shap.json
├── docs/
│   ├── API.md
│   ├── ARCHITECTURE.md
│   ├── DATABASE.md
│   ├── MODEL_CARD.md
│   ├── knowledge/             # approved policy documents for RAG
│   └── screenshots/
├── scripts/                   # dev.sh, dev.ps1, train.sh, train.ps1, docker-up.ps1
├── docker-compose.yml
├── .env.example
└── README.md
```

## Quick start with Docker

### Prerequisites
- Docker Desktop 4.x (Windows/macOS) or Docker Engine + Compose v2 (Linux).
- ~6 GB free disk if you also pull Qwen 2.5 7B (the AI assistant is optional; the app works without it).
- Model artifacts must exist. They are committed for the demo; otherwise run `scripts/train.sh` first.

### Start

```bash
cp .env.example .env      # Windows: copy .env.example .env
# edit JWT_SECRET in .env
docker compose up --build -d
docker compose ps
```

| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| API docs (Swagger) | http://localhost:8000/docs |
| Health | http://localhost:8000/api/health |
| ChromaDB | http://localhost:8001 |
| Ollama | http://localhost:11434 |

The backend container runs `alembic upgrade head` and seeds the demo database on first start.

### Enable the local LLM

```bash
docker compose exec ollama ollama pull qwen2.5:7b
# or run the one-shot downloader:
docker compose --profile models up ollama-init
```

Until the model is pulled, `/api/health` reports `ollama.available: false` and chat answers use the labelled deterministic fallback.

### Stop

```bash
docker compose down          # keep volumes
docker compose down -v       # delete database, Chroma and model volumes
```

## Local development

### Prerequisites
- Python 3.11–3.13, Node.js 20+, npm 10+.
- Optional: PostgreSQL 16 (SQLite is the zero-dependency default).
- Optional: Ollama with `qwen2.5:7b` for generated answers.

### Backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
source .venv/bin/activate
pip install -r requirements-dev.txt
cp ../.env.example ../.env      # optional; defaults work with SQLite
python -m uvicorn app.main:app --reload --port 8000
```

The first start creates `bankguard.db`, applies the schema, seeds 480 synthetic customers with predictions and alerts, and registers the active model version.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Vite serves http://localhost:5173 and proxies `/api` to `http://localhost:8000`.

### One command

```bash
./scripts/dev.sh          # macOS/Linux
powershell -ExecutionPolicy Bypass -File scripts/dev.ps1   # Windows
```

## Demo accounts

| Role | Email | Password | Can do |
|---|---|---|---|
| Admin | `admin@bankguard.ai` | `Admin@12345` | Everything, users, thresholds, audit |
| Analyst | `analyst@bankguard.ai` | `Analyst@12345` | Score customers, create customers, generate recommendations, acknowledge alerts |
| Viewer | `viewer@bankguard.ai` | `Viewer@12345` | Read dashboards, customers, predictions, alerts, chats |

Demo credentials are for local demonstration only. Change them before exposing the service.

## Dataset

The demo uses a synthetic dataset generated with `dataset/generate_dataset.py` (seed 42, 12,000 rows, 12,024 raw including injected duplicates/missing values for the cleaning demonstration).

Columns: `CreditScore`, `Geography`, `Gender`, `Age`, `Tenure`, `Balance`, `NumOfProducts`, `HasCrCard`, `IsActiveMember`, `EstimatedSalary`, `Exited`.

The generator combines realistic marginal distributions with a latent churn process (Germany weighting, inactivity, single-product penalty, age and balance effects), so the model learns a non-trivial pattern rather than a deterministic rule. You can replace `dataset/bank_churn.csv` with the Kaggle *Churn Modelling* file; the training pipeline expects the same columns and `Exited` target.

Dataset fingerprint (SHA-256): `eb8e290f62a18f44ad48581d3f7525bbe0875cad4a2699c44027217bcac033bc`.

## Machine learning workflow

```bash
python dataset/generate_dataset.py --rows 12000 --seed 42
python training/train.py          # stratified split, hyperparameter search, calibration, joblib
python training/evaluate.py       # metrics, ROC/PR curves, confusion matrix
python training/explain.py        # global SHAP ranking
```

Pipeline details:
- Clean missing values, remove duplicates, clip invalid ranges.
- Encode categorical features with `OneHotEncoder`, scale numerics inside a scikit-learn `Pipeline`.
- Stratified train/validation/test split (60/20/20).
- `RandomizedSearchCV` over XGBoost depth, learning rate, subsampling, colsample and regularisation.
- Threshold selected on validation data, then evaluated once on the hold-out test set.
- Probability calibration is checked before deployment; the final artifact, metadata and metrics are written with Joblib/JSON.

To reproduce or retrain on Windows:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/train.ps1
```

## Model performance

Hold-out test set (2,400 rows), model `xgb-churn-v1`, decision threshold **0.27**:

| Metric | Value |
|---|---|
| Accuracy | 0.7808 |
| Precision | 0.5265 |
| Recall | 0.7667 |
| F1 | 0.6243 |
| ROC-AUC | 0.8505 |
| Average precision | 0.6349 |

Confusion matrix: TN 1,437 · FP 393 · FN 133 · TP 437.

At the conventional 0.5 threshold the model is more precise but misses more churners (precision 0.6714, recall 0.4158). The deployed threshold favours recall because a missed high-risk customer is more expensive than a retention call. These numbers are reported exactly as produced by `training/evaluate.py`; they are **not** illustrative placeholders. See [docs/MODEL_CARD.md](docs/MODEL_CARD.md) for limitations.

## Risk scoring engine

- Score = `round(churn_probability × 100)`, clipped to 0–100.
- Default bands: **0–30 low**, **31–60 medium**, **61–100 high**.
- Default alerts: high at **61**, critical at **85**, decision threshold **0.27–0.30** depending on the training run.
- Admins can change bands, alert thresholds and the decision threshold in **Settings**; changes are audited and take effect immediately without retraining.
- Every prediction response includes the active thresholds, so the UI never hardcodes them.

## Explainability with SHAP

- `shap.TreeExplainer` on the XGBoost booster, with one-hot contributions aggregated back to the ten original features.
- Per prediction: base value, all factors, top positive drivers, protective factors, check sum and a narrative generated only from those factors.
- Global view: mean absolute SHAP over a training sample (`models/global_shap.json`) and XGBoost gain importance.
- The UI explicitly states that SHAP describes model behaviour, not causality.

## AI assistant, RAG and voice

**Chat:** `POST /api/chat` builds a grounded prompt from live database facts (counts, risk bands, top-risk customers, geography) plus retrieved policy chunks. Answers include `sources` with `kind: "data"` or `kind: "document"` and a `mode` of `ollama` or `fallback`.

**LLM adapter:** LangChain's `ChatOllama` calls the local Qwen model; a direct HTTP Ollama client remains as a fallback if LangChain is unavailable.

**RAG:** five approved documents in `docs/knowledge/` (retention playbook, risk-scoring policy, model governance, churn driver analysis, outreach and data protection) are chunked by heading, embedded, hashed and cached. The backend uses the ChromaDB server when `CHROMA_HOST` is set, otherwise an embedded persistent client.

**Voice:** `POST /api/voice/transcribe` accepts webm/wav/mp3/ogg/mp4 up to 15 MB and transcribes with faster-whisper. If Whisper is unavailable, the UI uses the browser's `SpeechRecognition`; if neither is available, the text fallback works. Answers are spoken with the browser's `speechSynthesis`, selecting `hi-IN` or `kn-IN` voices when present.

## Alerts and monitoring

Alerts are created by the prediction service and the model guardrail check:

| Category | Trigger |
|---|---|
| `high_churn_probability` | Score ≥ high-risk alert threshold |
| `new_high_risk` | Customer newly enters the high band |
| `activity_change` | Material change versus the previous score |
| `model_degradation` | ROC-AUC below 0.70 or missing artifacts |
| `prediction_failure` | Validation or inference failure |

Analysts and admins can acknowledge alerts; viewers have read-only access.

## API reference

Full request/response examples: [docs/API.md](docs/API.md). Interactive docs: `http://localhost:8000/docs`.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | public | App, database, model, Ollama and RAG status |
| POST | `/api/auth/register` | public | Create a viewer account |
| POST | `/api/auth/login` | public | JWT access token |
| GET | `/api/auth/me` | any | Current user |
| GET/POST | `/api/auth/users` | admin | List/create users |
| PATCH | `/api/auth/users/{id}/role` | admin | Change role |
| PATCH | `/api/auth/users/{id}/status` | admin | Enable/disable user |
| GET | `/api/analytics/summary` | any | KPI summary |
| GET | `/api/analytics/churn-trends` | any | All chart series |
| GET | `/api/analytics/risk-distribution` | any | Risk bands |
| GET | `/api/analytics/geography` | any | Geography breakdown |
| GET | `/api/customers` | any | Search, filter, sort, paginate |
| GET | `/api/customers/{id}` | any | Profile and history |
| POST | `/api/customers` | analyst | Create customer |
| GET | `/api/customers/export` | any | CSV export |
| POST | `/api/predict` | analyst | Score customer or what-if |
| GET | `/api/predictions` | any | Prediction history |
| GET | `/api/predictions/stats/overview` | any | Live scoring stats |
| GET | `/api/predictions/{id}` | any | Prediction detail |
| GET | `/api/alerts` | any | Filtered alert list |
| PATCH | `/api/alerts/{id}` | analyst | Acknowledge alert |
| POST | `/api/alerts/read-all` | analyst | Acknowledge all |
| GET | `/api/models/status` | any | Model card, metrics, dataset |
| GET | `/api/models/versions` | any | Registry |
| GET | `/api/models/shap-global` | any | Global SHAP ranking |
| POST | `/api/models/check` | admin | Guardrail check |
| POST | `/api/retention/recommend` | analyst | Generate recommendation |
| GET | `/api/retention/recommendations` | any | List recommendations |
| POST | `/api/chat` | any | Grounded assistant |
| GET | `/api/chat/history` | any | Session messages |
| GET | `/api/chat/sessions` | any | User sessions |
| GET | `/api/voice/status` | any | Whisper availability |
| POST | `/api/voice/transcribe` | any | Audio to text |
| GET/PUT | `/api/settings` | any / admin | Thresholds and AI status |
| GET | `/api/audit-logs` | admin | Audit trail |
| GET | `/api/admin/stats` | admin | System counts |

Example:

```bash
TOKEN=$(curl -s -X POST http://localhost:8000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"analyst@bankguard.ai","password":"Analyst@12345"}' | jq -r .access_token)

curl -s http://localhost:8000/api/analytics/summary -H "Authorization: Bearer $TOKEN"

curl -s -X POST http://localhost:8000/api/predict \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"features":{"credit_score":520,"geography":"Germany","gender":"Female","age":57,
       "tenure":1,"balance":145000,"num_products":1,"has_credit_card":false,
       "is_active_member":false,"estimated_salary":62000},"persist":false}'
```

## Database schema

Eleven tables managed by Alembic:

| Table | Purpose |
|---|---|
| `users` | Accounts, bcrypt hashes, roles, status, last login |
| `customers` | Synthetic banking profile and ten model features |
| `customer_transactions` | Recent activity used in the profile view |
| `predictions` | Probability, score, band, SHAP factors, explanation, latency |
| `risk_scores` | Score history with band and thresholds |
| `alerts` | Category, severity, read state, customer link |
| `retention_recommendations` | Headline, rationale, actions, priority, status |
| `chat_history` | Session, role, content, language, sources, mode |
| `model_versions` | Registry, metrics, artifact path, active flag |
| `audit_logs` | Actor, action, entity, details, IP |
| `app_settings` | Runtime threshold overrides |

Apply migrations:

```bash
cd backend
DATABASE_URL=postgresql+psycopg://bankguard:bankguard@localhost:5432/bankguard python -m alembic upgrade head
```

SQLite local default: `sqlite:///../bankguard.db`. See [docs/DATABASE.md](docs/DATABASE.md).

## Security

- JWT (HS256) with configurable expiry; the secret comes from `JWT_SECRET`.
- bcrypt password hashing through passlib, with explicit 72-byte truncation.
- RBAC enforced by FastAPI dependencies, not just hidden UI.
- Pydantic validation on every request; generic 500 responses; database errors return 503 without leaking SQL.
- CORS allow-list from `CORS_ORIGINS`.
- Audit logging for registration, login, predictions, customer creation, recommendations, threshold changes and user administration.
- `.env` is gitignored; `.env.example` contains placeholders only.
- No real customer data; the seed generator is synthetic.

## Testing

```bash
# Backend: 47 tests (auth, RBAC, customers, predictions, ML, SHAP, AI, settings, services)
cd backend
python -m pytest tests -q

# Frontend: 10 component/unit tests
cd frontend
npm run test
npm run typecheck
npm run build
```

The backend suite uses a temporary SQLite database and the real trained artifact, so the full flow is exercised: customer input → FastAPI → XGBoost → probability → risk score → SHAP → retention → PostgreSQL → API response.

## Docker services

| Service | Image | Health check | Volume |
|---|---|---|---|
| `db` | `postgres:16-alpine` | `pg_isready` | `postgres_data` |
| `chromadb` | `chromadb/chroma` | v2 heartbeat | `chroma_data` |
| `ollama` | `ollama/ollama` | `ollama list` | `ollama_models` |
| `backend` | built from `backend/Dockerfile` | `/api/health` | — |
| `frontend` | built from `frontend/Dockerfile` | nginx root | — |

The frontend nginx container proxies `/api` to the backend, so the browser only needs one origin.

## Windows commands

```powershell
# 1. Clone and enter
cd bankguard-ai

# 2. Environment
copy .env.example .env
notepad .env      # set JWT_SECRET

# 3. Docker Desktop
docker compose up --build -d
docker compose ps
start http://localhost:3000

# 4. Pull the LLM (optional)
docker compose exec ollama ollama pull qwen2.5:7b

# Local development instead of Docker
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
python -m uvicorn app.main:app --reload --port 8000

cd ..\frontend
npm install
npm run dev

# One-command helpers
powershell -ExecutionPolicy Bypass -File scripts\dev.ps1
powershell -ExecutionPolicy Bypass -File scripts\train.ps1
powershell -ExecutionPolicy Bypass -File scripts\docker-up.ps1

# Tests
cd backend; python -m pytest tests -q
cd ..\frontend; npm run test; npm run build
```

## Troubleshooting

| Symptom | Fix |
|---|---|
| `model artifacts not found` | Run `python training/train.py` (or `scripts/train.ps1`). Artifacts live in `models/`. |
| Health shows `ollama.available: false` | Start Ollama and `ollama pull qwen2.5:7b`; the app still works with the labelled fallback. |
| Chat answers are English even when Hindi/Kannada is selected | The local model is offline; the fallback is English and appends a notice. |
| Chroma connection errors in Docker | Ensure `chromadb` is healthy; the backend falls back to the embedded client if `CHROMA_HOST` is empty. |
| `bcrypt` warning from passlib | Harmless on bcrypt 4+/5; hashing and login are tested. |
| Port already in use | Change `FRONTEND_PORT`, `BACKEND_PORT`, `POSTGRES_PORT` in `.env`. |
| Docker build fails on `COPY models/` | Train the model first or remove the model artifact from `.dockerignore` if you customised it. |
| Frontend blank page behind nginx | Confirm `/api/health` through the frontend origin and that `VITE_API_URL=/api`. |

## Limitations and future improvements

**Known limitations**
- The dataset is synthetic; metrics do not transfer directly to a real bank portfolio.
- No drift detection beyond the static guardrail check; no scheduled retraining.
- Voice recognition quality depends on the browser/Whisper model size (`tiny` by default).
- Ollama/Qwen is optional; without it the assistant uses a deterministic fallback.
- Retention actions are advisory; the app intentionally has no offer-sending integration.

**Future improvements**
- Scheduled retraining and data-drift monitoring with Evidently.
- Model registry promotion workflow and champion/challenger evaluation.
- SHAP waterfall and dependence plots.
- Per-segment fairness metrics and bias monitoring.
- Streaming transaction ingestion and real-time activity-change alerts.
- SSO/OIDC, MFA and fine-grained data-access policies.
- Kubernetes manifests and a managed PostgreSQL/Chroma deployment.

---

Built as a complete reference implementation of an explainable churn platform. Contributions and issues are welcome.
