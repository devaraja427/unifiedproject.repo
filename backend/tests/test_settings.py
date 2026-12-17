from __future__ import annotations

PAYLOAD = {
    "risk_low_max": 30,
    "risk_medium_max": 60,
    "alert_high_risk_threshold": 61,
    "alert_critical_risk_threshold": 85,
    "prediction_threshold": 0.3,
}


def test_settings_are_readable_by_viewer(client, viewer_headers):
    response = client.get("/api/settings", headers=viewer_headers)
    assert response.status_code == 200
    body = response.json()
    assert "thresholds" in body
    assert body["thresholds"]["risk_low_max"] == 30
    assert "ai" in body


def test_only_admin_can_update_thresholds(client, viewer_headers, analyst_headers, admin_headers):
    assert client.put("/api/settings", json=PAYLOAD, headers=viewer_headers).status_code == 403
    assert client.put("/api/settings", json=PAYLOAD, headers=analyst_headers).status_code == 403
    response = client.put("/api/settings", json=PAYLOAD, headers=admin_headers)
    assert response.status_code == 200
    assert response.json()["thresholds"]["risk_medium_max"] == 60


def test_invalid_threshold_order_is_rejected(client, admin_headers):
    payload = dict(PAYLOAD, risk_low_max=60, risk_medium_max=30)
    response = client.put("/api/settings", json=payload, headers=admin_headers)
    assert response.status_code == 422


def test_audit_logs_are_admin_only(client, viewer_headers, admin_headers):
    assert client.get("/api/audit-logs", headers=viewer_headers).status_code == 403
    response = client.get("/api/audit-logs", headers=admin_headers)
    assert response.status_code == 200
    assert response.json()["items"]


def test_admin_stats(client, admin_headers):
    response = client.get("/api/admin/stats", headers=admin_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["counts"]["customers"] >= 14
    assert body["counts"]["users"] >= 3


def test_guardrail_check(client, admin_headers):
    response = client.post("/api/models/check", headers=admin_headers)
    assert response.status_code == 200
    assert response.json()["status"] in {"healthy", "degraded"}
