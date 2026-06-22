import os

from dotenv import load_dotenv
from fastapi.testclient import TestClient

import main


load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))
client = TestClient(main.app)


def get_token():
    response = client.post(
        "/token",
        data={
            "username": "admin",
            "password": os.environ["ADMIN_PASSWORD"],
        },
    )
    assert response.status_code == 200, f"Login failed: {response.text}"
    return response.json()["access_token"]


def auth_headers():
    return {"Authorization": f"Bearer {get_token()}"}


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] in {"ok", "degraded"}


def test_analyze_transaction():
    payload = {
        "user_id": "user_001",
        "card_id": "card_001",
        "transaction_amt_inr": 50000,
        "spike_ratio": 3.5,
        "hour_ist": 2,
        "card_type": "visa",
        "card_category": "debit",
    }
    response = client.post("/analyze-transaction", json=payload, headers=auth_headers())
    assert response.status_code == 200, f"Analyze failed: {response.text}"
    body = response.json()
    assert "risk_score" in body
    assert body["action"] in {"ALLOW", "HOLD", "BLOCK"}


def test_stats():
    response = client.get("/stats", headers=auth_headers())
    assert response.status_code == 200


def test_transactions():
    response = client.get("/transactions", headers=auth_headers())
    assert response.status_code == 200
    assert isinstance(response.json(), list)


if __name__ == "__main__":
    test_health()
    test_analyze_transaction()
    test_stats()
    test_transactions()
    print("\nAll tests passed")
