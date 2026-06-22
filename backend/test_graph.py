import json
import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi.testclient import TestClient

import main


PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(Path(__file__).resolve().parent / ".env")


def test_graph_score_is_returned_for_sample_transaction():
    with open(PROJECT_ROOT / "data" / "simulated_50_users.json", "r", encoding="utf-8") as f:
        users = json.load(f)

    user = users[0]
    test_data = {
        "user_id": user["user_id"],
        "card_id": user["card_id"],
        "transaction_amt_inr": user["avg_30d"] * 1.2,
        "avg_30d": user["avg_30d"],
        "hour_ist": 14,
        "spike_ratio": 1.2,
        "card_type": user.get("card_type", user.get("card4", "visa")),
        "card_category": user.get("card_category", user.get("card6", "debit")),
        "p_emaildomain": "gmail.com",
        "product_cd": "W",
    }

    client = TestClient(main.app)
    login = client.post(
        "/token",
        data={"username": "admin", "password": os.environ["ADMIN_PASSWORD"]},
    )
    assert login.status_code == 200, login.text
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    response = client.post("/analyze-transaction", json=test_data, headers=headers)
    assert response.status_code == 200, response.text

    result = response.json()
    assert "graph_score" in result
    assert 0 <= float(result["graph_score"]) <= 1
    assert "risk_score" in result
    assert result["action"] in {"ALLOW", "HOLD", "BLOCK"}
