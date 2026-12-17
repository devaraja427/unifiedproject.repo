"""Shared pytest fixtures.

The suite runs against a temporary SQLite database and the real trained model,
so API, ML and database paths are exercised together.
"""
from __future__ import annotations

import os
import tempfile
from pathlib import Path

_TMP = Path(tempfile.mkdtemp(prefix="bankguard-tests-"))
os.environ.update(
    {
        "DATABASE_URL": f"sqlite:///{_TMP / 'test.db'}",
        "SEED_DEMO_DATA": "false",
        "ENVIRONMENT": "test",
        "JWT_SECRET": "bankguard-test-secret-key-0123456789abcdef",
        "CHROMA_DIR": str(_TMP / "chroma"),
        "WHISPER_MODEL": "tiny",
        "OLLAMA_BASE_URL": "http://127.0.0.1:9",
        "OLLAMA_TIMEOUT": "0.5",
    }
)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.core.security import hash_password  # noqa: E402
from app.database.session import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Customer, User  # noqa: E402

USERS = [
    ("admin@test.bank", "Admin@12345", "Test Admin", "admin"),
    ("analyst@test.bank", "Analyst@12345", "Test Analyst", "analyst"),
    ("viewer@test.bank", "Viewer@12345", "Test Viewer", "viewer"),
]

CUSTOMERS = [
    dict(first="Diya", last="Rao", age=57, gender="Female", geography="Germany", credit_score=520,
         tenure=1, balance=145000, num_products=1, has_credit_card=False, is_active_member=False,
         estimated_salary=62000),
    dict(first="Arjun", last="Nair", age=52, gender="Male", geography="Germany", credit_score=540,
         tenure=2, balance=132000, num_products=1, has_credit_card=False, is_active_member=False,
         estimated_salary=71000),
    dict(first="Meera", last="Iyer", age=45, gender="Female", geography="France", credit_score=600,
         tenure=3, balance=98000, num_products=2, has_credit_card=True, is_active_member=True,
         estimated_salary=64000),
    dict(first="Kabir", last="Shah", age=39, gender="Male", geography="Spain", credit_score=610,
         tenure=4, balance=12000, num_products=2, has_credit_card=True, is_active_member=False,
         estimated_salary=58000),
    dict(first="Anaya", last="Gupta", age=31, gender="Female", geography="France", credit_score=780,
         tenure=8, balance=42000, num_products=2, has_credit_card=True, is_active_member=True,
         estimated_salary=88000),
    dict(first="Rohan", last="Verma", age=28, gender="Male", geography="Spain", credit_score=800,
         tenure=6, balance=30000, num_products=2, has_credit_card=True, is_active_member=True,
         estimated_salary=52000),
    dict(first="Ishita", last="Menon", age=63, gender="Female", geography="Germany", credit_score=590,
         tenure=5, balance=160000, num_products=1, has_credit_card=True, is_active_member=False,
         estimated_salary=48000),
    dict(first="Vikram", last="Bose", age=48, gender="Male", geography="France", credit_score=650,
         tenure=7, balance=76000, num_products=3, has_credit_card=True, is_active_member=True,
         estimated_salary=99000),
    dict(first="Sara", last="Khan", age=35, gender="Female", geography="Spain", credit_score=560,
         tenure=1, balance=0, num_products=1, has_credit_card=False, is_active_member=True,
         estimated_salary=41000),
    dict(first="Nikhil", last="Pillai", age=42, gender="Male", geography="France", credit_score=720,
         tenure=9, balance=112000, num_products=2, has_credit_card=True, is_active_member=True,
         estimated_salary=120000),
    dict(first="Tara", last="Singh", age=29, gender="Female", geography="Germany", credit_score=690,
         tenure=2, balance=58000, num_products=2, has_credit_card=False, is_active_member=True,
         estimated_salary=54000),
    dict(first="Aditya", last="Kulkarni", age=59, gender="Male", geography="Spain", credit_score=480,
         tenure=4, balance=210000, num_products=3, has_credit_card=False, is_active_member=False,
         estimated_salary=67000),
    dict(first="Priya", last="Reddy", age=33, gender="Female", geography="France", credit_score=760,
         tenure=5, balance=22000, num_products=2, has_credit_card=True, is_active_member=True,
         estimated_salary=75000),
    dict(first="Dev", last="Malhotra", age=46, gender="Male", geography="Germany", credit_score=630,
         tenure=6, balance=88000, num_products=1, has_credit_card=True, is_active_member=True,
         estimated_salary=83000),
]

HIGH_RISK_REF = "TST-0001"


def _seed() -> None:
    db = SessionLocal()
    try:
        if db.query(User).count() == 0:
            for email, password, name, role in USERS:
                db.add(User(email=email, full_name=name, hashed_password=hash_password(password), role=role))
        if db.query(Customer).count() == 0:
            for index, row in enumerate(CUSTOMERS, start=1):
                db.add(
                    Customer(
                        customer_ref=f"TST-{index:04d}",
                        first_name=row["first"],
                        last_name=row["last"],
                        email=f"test{index}@example.com",
                        age=row["age"],
                        gender=row["gender"],
                        geography=row["geography"],
                        credit_score=row["credit_score"],
                        tenure=row["tenure"],
                        balance=row["balance"],
                        num_products=row["num_products"],
                        has_credit_card=row["has_credit_card"],
                        is_active_member=row["is_active_member"],
                        estimated_salary=row["estimated_salary"],
                    )
                )
        db.commit()
    finally:
        db.close()


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        _seed()
        yield test_client


def _login(client: TestClient, email: str, password: str) -> dict[str, str]:
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture(scope="session")
def admin_headers(client):
    return _login(client, "admin@test.bank", "Admin@12345")


@pytest.fixture(scope="session")
def analyst_headers(client):
    return _login(client, "analyst@test.bank", "Analyst@12345")


@pytest.fixture(scope="session")
def viewer_headers(client):
    return _login(client, "viewer@test.bank", "Viewer@12345")


@pytest.fixture(scope="session")
def high_risk_customer(client, analyst_headers):
    response = client.get("/api/customers", params={"q": HIGH_RISK_REF}, headers=analyst_headers)
    assert response.status_code == 200
    return response.json()["items"][0]
