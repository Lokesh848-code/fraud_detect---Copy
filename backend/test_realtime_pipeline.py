import argparse
import os
import sys
import time

import requests
from dotenv import load_dotenv

from database import get_transaction_by_id, validate_transaction_storage
from realtime_simulation import generate_transaction

load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

DEFAULT_API_BASE = os.getenv("API_BASE", "http://localhost:8001")
USERNAME = os.getenv("SIM_USERNAME", "admin")
PASSWORD = os.getenv("SIM_PASSWORD") or os.getenv("ADMIN_PASSWORD")
if not PASSWORD:
    raise RuntimeError("SIM_PASSWORD or ADMIN_PASSWORD must be set")

REQUIRED_DB_FIELDS = [
    "user_id",
    "card_id",
    "transaction_amt_inr",
    "spike_ratio",
    "hour_ist",
    "city",
    "payment_method",
    "sender_name",
    "sender_handle",
    "receiver_name",
    "scenario_type",
    "timestamp",
]


def risk_bucket(risk_score):
    if risk_score <= 0.44:
        return "low"
    if risk_score <= 0.74:
        return "medium"
    return "high"


def get_token(api_base):
    response = requests.post(
        f"{api_base}/token",
        data={"username": USERNAME, "password": PASSWORD},
        timeout=10,
    )
    response.raise_for_status()
    return response.json()["access_token"]


def call_analyze(api_base, token, txn):
    response = requests.post(
        f"{api_base}/analyze-transaction",
        json=txn,
        headers={"Authorization": f"Bearer {token}"},
        timeout=20,
    )
    response.raise_for_status()
    return response.json()


def assert_db_row_matches(txn_id, source_txn):
    row = get_transaction_by_id(int(txn_id))
    assert row, f"transaction {txn_id} was not found in database"

    missing = [field for field in REQUIRED_DB_FIELDS if field not in row]
    assert not missing, f"database row missing fields: {missing}"

    comparisons = {
        "user_id": source_txn["user_id"],
        "card_id": source_txn["card_id"],
        "transaction_amt_inr": source_txn["transaction_amt_inr"],
        "spike_ratio": source_txn["spike_ratio"],
        "hour_ist": source_txn["hour_ist"],
        "city": source_txn["city"],
        "payment_method": source_txn["payment_method"],
        "sender_name": source_txn["sender_name"],
        "sender_handle": source_txn["sender_handle"],
        "receiver_name": source_txn["receiver_name"],
        "scenario_type": source_txn["scenario_type"],
        "timestamp": source_txn["timestamp"],
    }

    for field, expected in comparisons.items():
        actual = row.get(field)
        if isinstance(expected, float):
            assert abs(float(actual or 0) - expected) < 0.001, (
                f"{field} mismatch: expected {expected}, got {actual}"
            )
        else:
            assert str(actual) == str(expected), (
                f"{field} mismatch: expected {expected}, got {actual}"
            )


def build_fair_transaction():
    txn = generate_transaction("low")
    txn.update(
        transaction_amt_inr=3000.0,
        spike_ratio=0.1,
        avg_30d=100000.0,
        hour_ist=18,
        card_type="visa",
        card_category="debit",
        city="Mumbai",
        user_id=f"FAIR_TEST_{int(time.time() * 1000)}",
        card_id="FAIR_CARD",
        scenario_type="fair_threshold_check",
        scenario_label="Fair Threshold Check",
    )
    return txn


def main():
    parser = argparse.ArgumentParser(description="End-to-end realtime fraud pipeline test")
    parser.add_argument("--api-base", default=DEFAULT_API_BASE)
    args = parser.parse_args()

    token = get_token(args.api_base)
    storage_check = validate_transaction_storage()
    assert storage_check["ok"], f"database integrity check failed: {storage_check}"

    requested_mix = ["low"] * 5 + ["medium"] * 3 + ["high"] * 2
    actual_buckets = {"low": 0, "medium": 0, "high": 0}
    responses = []

    for requested_band in requested_mix:
        txn = generate_transaction(requested_band)
        result = call_analyze(args.api_base, token, txn)
        bucket = risk_bucket(float(result["risk_score"]))
        actual_buckets[bucket] += 1
        responses.append((txn, result, bucket))
        assert_db_row_matches(result["txn_id"], txn)

    assert all(count > 0 for count in actual_buckets.values()), (
        f"expected mixed low/medium/high returned scores, got {actual_buckets}"
    )

    fair_txn = build_fair_transaction()
    fair_result = call_analyze(args.api_base, token, fair_txn)
    assert float(fair_result["risk_score"]) <= 0.10, fair_result
    assert fair_result["explanation"] == "It is a fair transaction.", fair_result
    assert_db_row_matches(fair_result["txn_id"], fair_txn)

    suspicious = next((item for item in responses if item[2] == "high"), None)
    assert suspicious, "no high-risk response available for explanation threshold check"
    assert suspicious[1]["explanation"] != "It is a fair transaction.", suspicious[1]

    print("Realtime pipeline test passed")
    print(f"Generated API risk buckets: {actual_buckets}")
    print(f"Fair threshold txn_id: {fair_result['txn_id']}")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Realtime pipeline test failed: {exc}", file=sys.stderr)
        raise
