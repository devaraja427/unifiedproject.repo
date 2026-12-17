from __future__ import annotations


def test_login_returns_token_and_user(client):
    response = client.post("/api/auth/login", json={"email": "admin@test.bank", "password": "Admin@12345"})
    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["role"] == "admin"
    assert "access_token" in body


def test_login_rejects_wrong_password(client):
    response = client.post("/api/auth/login", json={"email": "admin@test.bank", "password": "wrong-password"})
    assert response.status_code == 401


def test_me_requires_token(client, analyst_headers):
    assert client.get("/api/auth/me").status_code == 401
    response = client.get("/api/auth/me", headers=analyst_headers)
    assert response.status_code == 200
    assert response.json()["email"] == "analyst@test.bank"


def test_register_creates_viewer(client):
    response = client.post(
        "/api/auth/register",
        json={"email": "newviewer@test.bank", "password": "Viewer@12345", "full_name": "New Viewer"},
    )
    assert response.status_code == 201, response.text
    assert response.json()["user"]["role"] == "viewer"


def test_register_rejects_duplicate_email(client):
    payload = {"email": "dupe@test.bank", "password": "Viewer@12345", "full_name": "Dupe User"}
    assert client.post("/api/auth/register", json=payload).status_code == 201
    assert client.post("/api/auth/register", json=payload).status_code == 409


def test_role_based_access(client, viewer_headers, analyst_headers, admin_headers):
    assert client.get("/api/auth/users", headers=viewer_headers).status_code == 403
    assert client.get("/api/auth/users", headers=analyst_headers).status_code == 403
    assert client.get("/api/auth/users", headers=admin_headers).status_code == 200


def test_admin_can_create_user(client, admin_headers):
    response = client.post(
        "/api/auth/users",
        headers=admin_headers,
        json={
            "email": "created@test.bank",
            "password": "Created@12345",
            "full_name": "Created User",
            "role": "analyst",
        },
    )
    assert response.status_code == 201, response.text
    assert response.json()["role"] == "analyst"
