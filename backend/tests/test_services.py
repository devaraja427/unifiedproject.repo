from __future__ import annotations

from app.services.retention import recommend
from app.services.risk import severity_for


class FakeThresholds:
    low_max = 30
    medium_max = 60
    alert_high = 61
    alert_critical = 85


def test_retention_flags_inactive_single_product_customer():
    features = {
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
    result = recommend(
        features,
        0.91,
        "high",
        [{"feature": "IsActiveMember", "contribution": 0.4, "label": "Active membership"}],
    )
    titles = " ".join(action.lower() for action in result["actions"])
    details = " ".join(action["title"].lower() for action in result["action_details"])
    assert "re-engagement" in titles or "re-engagement" in details
    assert "bundle a second product" in titles or "bundle a second product" in details
    assert result["priority"] == "high"


def test_retention_never_promises_automatic_offers():
    features = {
        "CreditScore": 780,
        "Geography": "France",
        "Gender": "Male",
        "Age": 30,
        "Tenure": 8,
        "Balance": 42000,
        "NumOfProducts": 2,
        "HasCrCard": 1,
        "IsActiveMember": 1,
        "EstimatedSalary": 88000,
    }
    result = recommend(features, 0.05, "low", [])
    assert result["actions"]
    assert "advisory" in result["rationale"].lower() or "advisory" in result["headline"].lower()
    assert result["priority"] == "low"


def test_severity_mapping():
    thresholds = FakeThresholds()
    assert severity_for(20, thresholds) == "info"
    assert severity_for(45, thresholds) == "info"
    assert severity_for(61, thresholds) == "high"
    assert severity_for(85, thresholds) == "critical"
