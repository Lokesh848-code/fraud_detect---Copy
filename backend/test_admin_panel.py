import argparse
import os
import sys
import time
from dotenv import load_dotenv

from fastapi.testclient import TestClient

import main

load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))


def assert_admin_response(response, label: str, expected_status: int = 200):
    if response.status_code != expected_status:
        raise AssertionError(f"{label} returned HTTP {response.status_code}: {response.text}")
    payload = response.json()
    if not isinstance(payload, dict):
        raise AssertionError(f"{label} did not return a structured response: {payload}")
    if expected_status < 400 and ("status" not in payload or "message" not in payload):
        raise AssertionError(f"{label} did not return a success envelope: {payload}")
    return payload


def run_admin_flow(real_retrain: bool = False):
    client = TestClient(main.app)

    login = client.post("/token", data={"username": "admin", "password": os.environ["ADMIN_PASSWORD"]})
    if login.status_code != 200:
        raise AssertionError(f"Admin login failed: {login.status_code} {login.text}")
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    model_status = assert_admin_response(
        client.get("/api/admin/model-status", headers=headers),
        "model status",
    )
    if model_status["status"] != "success":
        raise AssertionError(f"Model status failed: {model_status}")

    before_status = assert_admin_response(
        client.get("/api/admin/retrain-status", headers=headers),
        "retrain status before",
    )

    if not real_retrain:
        main.run_retrain = lambda: {
            "status": "success",
            "message": "test retrain complete",
            "rows": 100,
            "features": ["transaction_amt_inr", "spike_ratio"],
        }
        main.load_runtime_models = lambda: None

    main._set_retrain_status(status="idle", message="")
    retrain = assert_admin_response(
        client.post("/api/admin/retrain", headers=headers),
        "start retrain",
    )
    if retrain["status"] != "success":
        raise AssertionError(f"Retrain did not start: {retrain}")

    final_status = None
    deadline = time.time() + 60
    while time.time() < deadline:
        status_response = assert_admin_response(
            client.get("/api/admin/retrain-status", headers=headers),
            "poll retrain status",
        )
        final_status = status_response["data"]["retrain_status"]
        if final_status["status"] in {"success", "failed", "skipped"}:
            break
        time.sleep(1)

    if not final_status or final_status["status"] not in {"success", "skipped"}:
        raise AssertionError(f"Retrain did not finish successfully: {final_status}")

    duplicate_job = main.retrain_jobs.create_running_job("admin-test")
    duplicate = assert_admin_response(
        client.post("/api/admin/retrain", headers=headers),
        "duplicate retrain",
        expected_status=409,
    )
    if "already in progress" not in duplicate.get("detail", "").lower():
        raise AssertionError(f"Duplicate retrain was not rejected: {duplicate}")
    if duplicate_job:
        main.retrain_jobs.complete_job(duplicate_job["id"], "failed", "test duplicate cleanup")

    alerts = assert_admin_response(
        client.get("/api/alerts?unreviewed_only=true", headers=headers),
        "fetch alerts",
    )
    open_alerts = alerts.get("data", {}).get("alerts", [])
    if open_alerts:
        alert_id = int(open_alerts[0]["id"])
        review = assert_admin_response(
            client.post(
                f"/api/alerts/{alert_id}/review",
                headers=headers,
                json={"notes": "Reviewed by admin test flow"},
            ),
            "review alert",
        )
        if review["status"] != "success":
            raise AssertionError(f"Alert review failed: {review}")
    else:
        review = assert_admin_response(
            client.post(
                "/api/alerts/999999999/review",
                headers=headers,
                json={"notes": "No open alerts; verifying structured error"},
            ),
            "review missing alert",
            expected_status=404,
        )
        if "not found" not in review.get("detail", "").lower():
            raise AssertionError(f"Missing alert did not return 404 detail: {review}")

    after_model_status = assert_admin_response(
        client.get("/api/admin/model-status", headers=headers),
        "model status after",
    )

    return {
        "before": before_status["data"]["retrain_status"],
        "after": final_status,
        "models": after_model_status["data"]["models"],
        "open_alerts_checked": len(open_alerts),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Admin panel backend test flow")
    parser.add_argument(
        "--real-retrain",
        action="store_true",
        help="Run the real retraining pipeline instead of a fast mocked retrain",
    )
    args = parser.parse_args()

    try:
        result = run_admin_flow(real_retrain=args.real_retrain)
        print("Admin panel test flow passed")
        print(result)
    except Exception as exc:
        print(f"Admin panel test flow failed: {exc}", file=sys.stderr)
        sys.exit(1)
