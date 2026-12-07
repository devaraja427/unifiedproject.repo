from __future__ import annotations

from tests.conftest import HIGH_RISK_REF


def test_list_customers_paginates(client, viewer_headers):
    response = client.get("/api/customers", params={"page": 1, "page_size": 5}, headers=viewer_headers)
    assert response.status_code == 200
    body = response.json()
    assert len(body["items"]) == 5
    assert body["total"] >= 14
    assert body["pages"] >= 3


def test_search_and_filter_customers(client, viewer_headers):
    search = client.get("/api/customers", params={"q": "Diya"}, headers=viewer_headers).json()
    assert search["total"] == 1
    assert search["items"][0]["customer_ref"] == HIGH_RISK_REF

    germany = client.get(
        "/api/customers", params={"geography": "Germany", "page_size": 50}, headers=viewer_headers
    ).json()
    assert germany["total"] >= 1
    assert all(item["geography"] == "Germany" for item in germany["items"])


def test_sort_by_age(client, viewer_headers):
    body = client.get(
        "/api/customers",
        params={"sort_by": "age", "sort_dir": "desc", "page_size": 3},
        headers=viewer_headers,
    ).json()
    ages = [item["age"] for item in body["items"]]
    assert ages == sorted(ages, reverse=True)


def test_customer_detail_and_missing_customer(client, viewer_headers):
    listing = client.get("/api/customers", params={"q": HIGH_RISK_REF}, headers=viewer_headers).json()
    customer_id = listing["items"][0]["id"]
    detail = client.get(f"/api/customers/{customer_id}", headers=viewer_headers)
    assert detail.status_code == 200
    body = detail.json()
    assert body["customer_ref"] == HIGH_RISK_REF
    assert "transactions" in body and "prediction_history" in body
    assert client.get("/api/customers/999999", headers=viewer_headers).status_code == 404


def test_create_customer_requires_analyst(client, viewer_headers, analyst_headers):
    payload = {
        "first_name": "Nova",
        "last_name": "Test",
        "age": 36,
        "gender": "Female",
        "geography": "France",
        "credit_score": 700,
        "tenure": 4,
        "balance": 50000,
        "num_products": 2,
        "has_credit_card": True,
        "is_active_member": True,
        "estimated_salary": 70000,
    }
    assert client.post("/api/customers", json=payload, headers=viewer_headers).status_code == 403
    created = client.post("/api/customers", json=payload, headers=analyst_headers)
    assert created.status_code == 201, created.text
    assert created.json()["full_name"] == "Nova Test"


def test_export_csv(client, viewer_headers):
    response = client.get("/api/customers/export", headers=viewer_headers)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    assert "customer_ref" in response.text.splitlines()[0]
