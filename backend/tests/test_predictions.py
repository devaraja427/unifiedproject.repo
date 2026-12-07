from __future__ import annotations

WHAT_IF = {
    "credit_score": 510,
    "geography": "Germany",
    "gender": "Female",
    "age": 58,
    "tenure": 1,
    "balance": 150000,
    "num_products": 1,
    "has_credit_card": False,
    "is_active_member": False,
    "estimated_salary": 60000,
}


def test_predict_existing_customer(client, analyst_headers, high_risk_customer):
    response = client.post(
        "/api/predict", json={"customer_id": high_risk_customer["id"]}, headers=analyst_headers
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert 0.0 <= body["churn_probability"] <= 1.0
    assert body["risk_score"] == round(body["churn_probability"] * 100)
    assert body["risk_level"] in {"low", "medium", "high"}
    assert body["prediction_id"] is not None
    assert body["persisted"] is True
    assert body["top_factors"]
    assert body["explanation"]
    assert body["model_version"]


def test_high_risk_profile_is_flagged(client, analyst_headers, high_risk_customer):
    body = client.post(
        "/api/predict", json={"customer_id": high_risk_customer["id"]}, headers=analyst_headers
    ).json()
    assert body["churn_probability"] > 0.5
    assert body["risk_level"] == "high"
    assert body["prediction"] == 1


def test_what_if_prediction_is_not_persisted(client, analyst_headers):
    response = client.post(
        "/api/predict", json={"features": WHAT_IF, "persist": False}, headers=analyst_headers
    )
    assert response.status_code == 200
    body = response.json()
    assert body["persisted"] is False
    assert body["prediction_id"] is None
    assert body["customer_id"] is None
    assert body["retention"] is not None


def test_prediction_validation_rejects_bad_input(client, analyst_headers):
    bad = dict(WHAT_IF, age=200)
    assert client.post("/api/predict", json={"features": bad}, headers=analyst_headers).status_code == 422
    assert (
        client.post("/api/predict", json={"features": {"age": 30}}, headers=analyst_headers).status_code
        == 422
    )
    assert client.post("/api/predict", json={}, headers=analyst_headers).status_code == 422


def test_viewer_cannot_predict(client, viewer_headers, high_risk_customer):
    response = client.post(
        "/api/predict", json={"customer_id": high_risk_customer["id"]}, headers=viewer_headers
    )
    assert response.status_code == 403


def test_prediction_history_and_stats(client, viewer_headers):
    listing = client.get("/api/predictions", params={"page_size": 5}, headers=viewer_headers)
    assert listing.status_code == 200
    assert listing.json()["total"] >= 1
    stats = client.get("/api/predictions/stats/overview", headers=viewer_headers)
    assert stats.status_code == 200
    assert stats.json()["total_predictions"] >= 1


def test_high_risk_prediction_creates_alert(client, analyst_headers, high_risk_customer, viewer_headers):
    client.post("/api/predict", json={"customer_id": high_risk_customer["id"]}, headers=analyst_headers)
    alerts = client.get(
        "/api/alerts", params={"customer_id": high_risk_customer["id"]}, headers=viewer_headers
    )
    assert alerts.status_code == 200
    assert alerts.json()["total"] >= 1
    assert alerts.json()["items"][0]["severity"] in {"high", "critical"}


def test_alert_can_be_marked_read(client, viewer_headers, analyst_headers, high_risk_customer):
    alerts = client.get(
        "/api/alerts", params={"customer_id": high_risk_customer["id"]}, headers=viewer_headers
    ).json()
    alert_id = alerts["items"][0]["id"]
    assert (
        client.patch(f"/api/alerts/{alert_id}", json={"is_read": True}, headers=viewer_headers).status_code
        == 403
    )
    response = client.patch(f"/api/alerts/{alert_id}", json={"is_read": True}, headers=analyst_headers)
    assert response.status_code == 200
    assert response.json()["is_read"] is True
