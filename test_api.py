import requests

BASE = "http://localhost:8001"

def get_token():
    r = requests.post(f"{BASE}/token", data={
        "username": "admin",
        "password": "admin123"
    })
    assert r.status_code == 200, f"Login failed: {r.text}"
    return r.json()["access_token"]

def test_health():
    r = requests.get(f"{BASE}/health")
    assert r.status_code == 200
    print("✅ Health check passed")

def test_analyze_transaction():
    token = get_token()
    headers = {"Authorization": f"Bearer {token}"}
    payload = {
        "user_id": "user_001",
        "card_id": "card_001",
        "TransactionAmt_INR": 50000,
        "spike_ratio": 3.5,
        "hour_IST": 2,
        "card4": "visa",
        "card6": "debit"
    }
    r = requests.post(f"{BASE}/analyze-transaction", json=payload, headers=headers)
    print("Status:", r.status_code)
    print("Response:", r.text)  # ← shows exact error
    assert r.status_code == 200, f"Analyze failed: {r.text}"
    assert "risk_score" in r.json()
    print("✅ Transaction analysis passed")

def test_stats():
    token = get_token()
    headers = {"Authorization": f"Bearer {token}"}
    r = requests.get(f"{BASE}/stats", headers=headers)
    assert r.status_code == 200
    print("✅ Stats endpoint passed")

def test_transactions():
    token = get_token()
    headers = {"Authorization": f"Bearer {token}"}
    r = requests.get(f"{BASE}/transactions", headers=headers)
    assert r.status_code == 200
    print("✅ Transactions endpoint passed")

if __name__ == "__main__":
    test_health()
    test_analyze_transaction()
    test_stats()
    test_transactions()
    print("\n✅ All tests passed!")