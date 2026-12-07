from __future__ import annotations

from app.database.session import SessionLocal
from app.api.routes.predictions import get_predictor
from app.services.risk import get_thresholds, score


def test_model_artifacts_are_loaded():
    predictor = get_predictor()
    status = predictor.status()
    assert status["loaded"] is True
    assert 0.5 < status["metrics"]["roc_auc"] <= 1.0
    assert status["feature_count"] == 10


def test_predictor_returns_valid_probability():
    predictor = get_predictor()
    probability = predictor.predict_proba(
        {
            "CreditScore": 520,
            "Geography": "Germany",
            "Gender": "Female",
            "Age": 57,
            "Tenure": 1,
            "Balance": 145000,
            "NumOfProducts": 1,
            "HasCrCard": 0,
            "IsActiveMember": 0,
            "EstimatedSalary": 62000,
        }
    )
    assert 0.0 <= probability <= 1.0
    assert probability > 0.5


def test_explanation_is_shap_based():
    predictor = get_predictor()
    features = {
        "CreditScore": 780,
        "Geography": "France",
        "Gender": "Male",
        "Age": 30,
        "Tenure": 8,
        "Balance": 40000,
        "NumOfProducts": 2,
        "HasCrCard": 1,
        "IsActiveMember": 1,
        "EstimatedSalary": 80000,
    }
    probability = predictor.predict_proba(features)
    explanation = predictor.explain(features)
    narrative = predictor.build_explanation(probability, explanation)
    assert explanation["factors"]
    assert all("contribution" in factor for factor in explanation["factors"])
    assert "churn probability" in narrative.lower()
    assert 0.0 <= probability <= 1.0


def test_risk_bands_and_thresholds():
    with SessionLocal() as db:
        thresholds = get_thresholds(db)
    assert score(0.0, thresholds) == (0, "low")
    assert score(0.30, thresholds) == (30, "low")
    assert score(0.31, thresholds) == (31, "medium")
    assert score(0.60, thresholds) == (60, "medium")
    assert score(0.61, thresholds) == (61, "high")
    assert score(1.0, thresholds) == (100, "high")


def test_global_shap_endpoint(client, viewer_headers):
    response = client.get("/api/models/shap-global", headers=viewer_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["ranking"]
    assert body["sample_size"] > 0


def test_model_status_and_versions(client, viewer_headers):
    status = client.get("/api/models/status", headers=viewer_headers)
    assert status.status_code == 200
    assert status.json()["loaded"] is True
    versions = client.get("/api/models/versions", headers=viewer_headers)
    assert versions.status_code == 200
