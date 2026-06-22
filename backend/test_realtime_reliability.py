import argparse
import os
import sys
import time

import requests
from dotenv import load_dotenv

from realtime_simulation import generate_transaction

load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

API_BASE = os.getenv("API_BASE", "http://localhost:8001")
USERNAME = os.getenv("SIM_USERNAME", "admin")
PASSWORD = os.getenv("SIM_PASSWORD") or os.getenv("ADMIN_PASSWORD")
if not PASSWORD:
    raise RuntimeError("SIM_PASSWORD or ADMIN_PASSWORD must be set")


def get_token(api_base):
    response = requests.post(
        f"{api_base}/token",
        data={"username": USERNAME, "password": PASSWORD},
        timeout=10,
    )
    response.raise_for_status()
    return response.json()["access_token"]


def get_json(api_base, token, path):
    response = requests.get(
        f"{api_base}{path}",
        headers={"Authorization": f"Bearer {token}", "Cache-Control": "no-cache"},
        timeout=15,
    )
    response.raise_for_status()
    return response.json()


def post_json(api_base, token, path, payload=None, timeout=20):
    response = requests.post(
        f"{api_base}{path}",
        json=payload or {},
        headers={"Authorization": f"Bearer {token}", "Cache-Control": "no-cache"},
        timeout=timeout,
    )
    response.raise_for_status()
    return response.json()


def analyze(api_base, token, txn):
    response = requests.post(
        f"{api_base}/analyze-transaction",
        json=txn,
        headers={"Authorization": f"Bearer {token}", "Cache-Control": "no-cache"},
        timeout=25,
    )
    response.raise_for_status()
    return response.json()


def latest_id(transactions):
    if not transactions:
        return 0
    return max(int(t["txn_id"]) for t in transactions)


def main():
    parser = argparse.ArgumentParser(description="Realtime reliability smoke test")
    parser.add_argument("--api-base", default=API_BASE)
    parser.add_argument("--count", type=int, default=8)
    parser.add_argument("--include-retrain", action="store_true")
    args = parser.parse_args()

    token = get_token(args.api_base)

    before_transactions = get_json(args.api_base, token, "/api/transactions?limit=5")
    before_stats = get_json(args.api_base, token, "/api/stats")
    before_latest = latest_id(before_transactions)
    before_processed = int(before_stats.get("processed", 0))

    created_ids = []
    requested_bands = ["low", "medium", "high"]
    for index in range(args.count):
        txn = generate_transaction(requested_bands[index % len(requested_bands)])
        result = analyze(args.api_base, token, txn)
        created_ids.append(int(result["txn_id"]))
        assert result["txn_id"], result
        assert result["action"] in {"ALLOW", "HOLD", "BLOCK"}, result

    time.sleep(1)

    transactions = get_json(args.api_base, token, f"/api/transactions?limit={max(args.count + 5, 20)}")
    dashboard_data = get_json(args.api_base, token, "/dashboard-data")
    stats = get_json(args.api_base, token, "/api/stats")
    users = get_json(args.api_base, token, "/api/users")
    hourly = get_json(args.api_base, token, "/api/volume/hourly")
    daily = get_json(args.api_base, token, "/api/trend/daily")
    cities = get_json(args.api_base, token, "/api/cities")
    cards = get_json(args.api_base, token, "/api/cards")
    model_status = get_json(args.api_base, token, "/admin/model-status")

    returned_ids = {int(t["txn_id"]) for t in transactions}
    missing_ids = [txn_id for txn_id in created_ids if txn_id not in returned_ids]
    assert not missing_ids, f"new transactions missing from /api/transactions: {missing_ids}"
    assert latest_id(transactions) >= max(created_ids), "latest transaction feed did not advance by id"
    assert latest_id(transactions) > before_latest, "latest transaction id did not advance"
    assert int(stats.get("processed", 0)) >= before_processed + args.count, (
        before_processed,
        stats,
    )
    assert dashboard_data["transactions"], "/dashboard-data returned no transactions"
    assert dashboard_data["stats"]["processed"] == stats["processed"], "dashboard stats mismatch"
    assert isinstance(users, list), "/api/users did not return a list"
    assert isinstance(hourly, list) and hourly, "hourly volume did not update"
    assert isinstance(daily, list) and daily, "daily trend did not update"
    assert isinstance(cities, list), "cities endpoint invalid"
    assert isinstance(cards, list), "cards endpoint invalid"
    assert "models" in model_status, "model status endpoint invalid"

    alerts = get_json(args.api_base, token, "/api/alerts?unreviewed_only=true")
    if alerts:
        reviewed = post_json(
            args.api_base,
            token,
            f"/api/alerts/{alerts[0]['id']}/review?reviewer=admin&notes=reliability-test",
        )
        assert reviewed.get("status") == "ok", reviewed

    if args.include_retrain:
        retrain = post_json(args.api_base, token, "/api/admin/retrain", timeout=320)
        assert retrain.get("status") in {"success", "error"}, retrain

    print("Realtime reliability test passed")
    print(f"Created transaction ids: {created_ids}")
    print(f"Stats processed: before={before_processed}, after={stats.get('processed')}")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Realtime reliability test failed: {exc}", file=sys.stderr)
        raise
