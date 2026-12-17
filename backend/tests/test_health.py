from __future__ import annotations


def test_root(client):
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["app"] == "BankGuard AI"


def test_health_reports_database_and_model(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"
    assert body["model"] == "ok"
    assert "ollama" in body


def test_openapi_schema_available(client):
    response = client.get("/openapi.json")
    assert response.status_code == 200
    assert "/api/predict" in response.json()["paths"]
