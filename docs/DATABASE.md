# Database schema

BankGuard AI uses SQLAlchemy 2 declarative models. PostgreSQL 16 is the target database; SQLite is supported for local development and the test suite. Alembic owns schema changes.

Apply migrations:

```bash
cd backend
python -m alembic upgrade head
```

Generate a new migration after model changes:

```bash
python -m alembic revision --autogenerate -m "describe change"
python -m alembic upgrade head
```

## Entity relationships

```mermaid
erDiagram
    USERS ||--o{ PREDICTIONS : creates
    USERS ||--o{ CHAT_HISTORY : owns
    USERS ||--o{ AUDIT_LOGS : acts
    CUSTOMERS ||--o{ CUSTOMER_TRANSACTIONS : has
    CUSTOMERS ||--o{ PREDICTIONS : scored
    CUSTOMERS ||--o{ RISK_SCORES : has
    CUSTOMERS ||--o{ ALERTS : raises
    CUSTOMERS ||--o{ RETENTION_RECOMMENDATIONS : receives
    PREDICTIONS ||--o{ RISK_SCORES : produces
    MODEL_VERSIONS ||--o{ PREDICTIONS : served
```

## Tables

### `users`
`id`, `email` (unique), `full_name`, `hashed_password`, `role` (`admin|analyst|viewer`), `is_active`, `created_at`, `last_login_at`.

### `customers`
`id`, `customer_ref` (unique, e.g. `CUS-00042`), `first_name`, `last_name`, `email`, `age`, `gender`, `geography`, `credit_score`, `tenure`, `balance`, `num_products`, `has_credit_card`, `is_active_member`, `estimated_salary`, `customer_since`, `created_at`, `updated_at`.

Index: `(geography, is_active_member)`.

### `customer_transactions`
`id`, `customer_id` → customers, `amount`, `transaction_type`, `channel`, `description`, `occurred_at`.

### `predictions`
`id`, `customer_id` (nullable for what-if), `user_id`, `model_version_id`, `churn_probability`, `prediction` (0/1), `prediction_label`, `risk_score`, `risk_level`, `decision_threshold`, `base_value`, `top_factors` (JSON), `protective_factors` (JSON), `all_factors` (JSON), `explanation`, `latency_ms`, `source`, `created_at`.

Indexes: `customer_id`, `risk_level`, `created_at`.

### `risk_scores`
`id`, `customer_id`, `prediction_id`, `score`, `risk_level`, `low_max`, `medium_max`, `created_at`. Stores the band configuration used at scoring time for auditability.

### `alerts`
`id`, `customer_id`, `prediction_id`, `category`, `severity`, `title`, `description`, `is_read`, `metadata` (JSON), `created_at`, `read_at`.

Indexes: `severity`, `category`, `is_read`, `created_at`, `customer_id`.

### `retention_recommendations`
`id`, `customer_id`, `prediction_id`, `headline`, `rationale`, `priority`, `actions` (JSON), `drivers` (JSON), `status`, `generated_by`, `created_at`.

### `chat_history`
`id`, `user_id`, `session_id`, `role` (`user|assistant`), `content`, `language`, `sources` (JSON), `mode`, `created_at`.

Index: `user_id`; sessions are grouped by `session_id`.

### `model_versions`
`id`, `version`, `algorithm`, `trained_at`, `roc_auc`, `metrics` (JSON), `feature_importance` (JSON), `artifact_path`, `metadata_path`, `is_active`, `notes`, `created_at`.

### `audit_logs`
`id`, `user_id`, `action`, `entity_type`, `entity_id`, `details` (JSON), `ip_address`, `created_at`.

### `app_settings`
`key` (primary key), `value`, `updated_by`, `updated_at`. Stores threshold overrides so admins can change bands without redeploying.

## Retention and privacy

- The demo contains synthetic data only.
- In production, apply row-level access policies, encrypt backups and define a retention schedule for predictions and audit logs.
- Deleting a customer cascades to transactions, predictions, risk scores and recommendations; alerts keep the record with `customer_id` set to null where configured.
- Chat history is scoped to the authenticated user and can be deleted per session.
