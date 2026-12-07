# Model card — BankGuard churn classifier

## Model details

| Field | Value |
|---|---|
| Name | `xgb-churn-v1` |
| Type | Binary classification (churn / no churn) |
| Algorithm | XGBoost `binary:logistic` inside a scikit-learn pipeline |
| Version | 1 |
| Trained | 2026-12-07 |
| Artifact | `models/xgb_churn_model.joblib` |
| Metadata | `models/model_metadata.json` |
| Owner | BankGuard AI demo (synthetic data) |
| License | Demo use only |

## Intended use

- Rank existing retail-banking customers by churn risk.
- Prioritise retention outreach and relationship-manager follow-up.
- Provide an explainable, auditable score for analysts.

**Out of scope:** credit decisions, pricing, eligibility, automatic offers, regulatory capital, or any decision affecting a customer without human review.

## Features

| Feature | Type | Notes |
|---|---|---|
| CreditScore | numeric | 300–900 |
| Geography | categorical | France, Germany, Spain |
| Gender | categorical | Female, Male |
| Age | numeric | 18–100 |
| Tenure | numeric | years with the bank |
| Balance | numeric | account balance |
| NumOfProducts | numeric | 1–4 |
| HasCrCard | binary | credit card holder |
| IsActiveMember | binary | active membership |
| EstimatedSalary | numeric | annual estimate |

## Training data

- Synthetic generator (`dataset/generate_dataset.py`, seed 42, 12,000 rows).
- 12,024 raw rows; duplicates and missing values were injected deliberately to exercise cleaning.
- 12,000 rows after cleaning; churn rate 23.7%.
- Dataset SHA-256: `eb8e290f62a18f44ad48581d3f7525bbe0875cad4a2699c44027217bcac033bc`.
- The generator encodes realistic marginal distributions plus a latent churn process. It is **not** a sample of real customers.

## Evaluation

Stratified hold-out test set: 2,400 rows. Threshold 0.27 selected on validation data.

| Metric | Value |
|---|---|
| Accuracy | 0.7808 |
| Precision | 0.5265 |
| Recall | 0.7667 |
| F1 | 0.6243 |
| ROC-AUC | 0.8505 |
| Average precision | 0.6349 |
| True negatives | 1,437 |
| False positives | 393 |
| False negatives | 133 |
| True positives | 437 |

At threshold 0.5: accuracy 0.8129, precision 0.6714, recall 0.4158, F1 0.5135. The deployed threshold intentionally trades precision for recall.

## Explainability

- SHAP `TreeExplainer` values are computed per prediction.
- One-hot contributions are summed back to the original feature.
- The UI and API show positive and negative contributions plus a narrative built only from those values.
- SHAP is an explanation of model behaviour, not evidence of causal effects.

## Limitations and risks

1. **Synthetic data.** Metrics are optimistic relative to a real portfolio and do not establish production performance.
2. **Distribution shift.** No live drift detection; the guardrail check is a static snapshot.
3. **Class imbalance.** Churn is ~24%; precision is moderate at the chosen recall-oriented threshold.
4. **Proxy variables.** Geography, age and gender can correlate with protected characteristics. The model must not be used to discriminate, and fairness testing is required before production.
5. **No causal claims.** Retention actions are hypotheses derived from model drivers, not proven interventions.
6. **Small feature set.** Transaction behaviour, service calls and competitor offers are not included.

## Ethical and operational guidance

- Always require human approval before contacting a customer.
- Do not use the score to deny service, increase prices or reduce support.
- Monitor segment-level performance and outcomes for disparate impact.
- Keep an audit trail of who scored whom and why.
- Retrain and re-evaluate when the portfolio or product mix changes materially.

## Maintenance

- Retrain with `scripts/train.sh` or `python training/train.py`.
- Compare ROC-AUC, recall and calibration on a fresh hold-out set before promoting a new version.
- Update `model_versions` and `models/model_metadata.json` when a new artifact is deployed.
- Re-run `training/explain.py` to refresh the global SHAP ranking.
