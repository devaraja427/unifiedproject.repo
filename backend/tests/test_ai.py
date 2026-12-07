from __future__ import annotations


def test_chat_answers_with_database_facts(client, viewer_headers, analyst_headers, high_risk_customer):
    client.post(
        "/api/predict", json={"customer_id": high_risk_customer["id"]}, headers=analyst_headers
    )
    response = client.post(
        "/api/chat",
        json={"message": "How many customers are at high risk?", "language": "en"},
        headers=viewer_headers,
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["mode"] in {"fallback", "ollama"}
    assert "high-risk" in body["answer"].lower() or "high risk" in body["answer"].lower()
    assert body["sources"]
    assert any(source["kind"] == "data" for source in body["sources"])
    assert body["session_id"]


def test_chat_cites_policy_documents(client, viewer_headers):
    response = client.post(
        "/api/chat",
        json={"message": "What is the approved retention policy for inactive members?", "language": "en"},
        headers=viewer_headers,
    )
    assert response.status_code == 200
    sources = response.json()["sources"]
    assert any(source["kind"] == "document" for source in sources)


def test_chat_history_is_persisted(client, viewer_headers):
    response = client.post(
        "/api/chat",
        json={"message": "What is the current churn rate?", "language": "en"},
        headers=viewer_headers,
    )
    session_id = response.json()["session_id"]
    history = client.get(
        "/api/chat/history", params={"session_id": session_id}, headers=viewer_headers
    )
    assert history.status_code == 200
    assert len(history.json()) >= 2
    sessions = client.get("/api/chat/sessions", headers=viewer_headers)
    assert sessions.status_code == 200
    assert any(row["session_id"] == session_id for row in sessions.json())


def test_retention_recommendation(client, viewer_headers, analyst_headers, high_risk_customer):
    response = client.post(
        "/api/retention/recommend",
        json={"customer_id": high_risk_customer["id"]},
        headers=analyst_headers,
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["headline"]
    assert body["actions"]
    assert body["priority"] in {"low", "medium", "high"}
    listing = client.get("/api/retention/recommendations", headers=viewer_headers)
    assert listing.status_code == 200
    assert listing.json()["total"] >= 1


def test_retention_requires_analyst(client, viewer_headers, high_risk_customer):
    response = client.post(
        "/api/retention/recommend",
        json={"customer_id": high_risk_customer["id"]},
        headers=viewer_headers,
    )
    assert response.status_code == 403


def test_voice_status(client, viewer_headers):
    response = client.get("/api/voice/status", headers=viewer_headers)
    assert response.status_code == 200
    body = response.json()
    assert "available" in body and "engine" in body


def test_transcribe_rejects_non_audio(client, viewer_headers):
    response = client.post(
        "/api/voice/transcribe",
        files={"file": ("note.txt", b"not audio", "text/plain")},
        data={"language": "en"},
        headers=viewer_headers,
    )
    assert response.status_code == 415


def test_transcribe_rejects_bad_language(client, viewer_headers):
    response = client.post(
        "/api/voice/transcribe",
        files={"file": ("clip.webm", b"fake audio", "audio/webm")},
        data={"language": "fr"},
        headers=viewer_headers,
    )
    assert response.status_code == 422
