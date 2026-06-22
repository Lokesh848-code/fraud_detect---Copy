import os
from pathlib import Path

import requests


PROJECT_ROOT = Path(__file__).resolve().parent.parent


def main():
    print("=" * 40)
    print("Full System Health Check")
    print("=" * 40)

    try:
        import torch

        gpu = torch.cuda.is_available()
        name = torch.cuda.get_device_name(0) if gpu else "N/A"
        print(f"GPU        : {'OK - ' + name if gpu else 'CPU only'}")
    except Exception:
        print("GPU        : FAIL")

    try:
        import redis

        r = redis.Redis(host="localhost", port=6379)
        r.ping()
        print("Redis      : OK")
    except Exception:
        print("Redis      : FAIL - start Memurai from Start Menu")

    try:
        import psycopg2

        conn = psycopg2.connect(
            host="localhost", database="fraud_db",
            user="fraud_user", password="pass123")
        conn.close()
        print("PostgreSQL : OK")
    except Exception as e:
        print(f"PostgreSQL : FAIL - {e}")

    try:
        requests.get("http://localhost:11434", timeout=5)
        print("Ollama     : OK")
    except Exception:
        print("Ollama     : FAIL - open Ollama from Start Menu")

    try:
        r = requests.get("http://localhost:8001/health", timeout=5)
        print(f"Fraud API  : OK - {r.json()}")
    except Exception:
        print("Fraud API  : FAIL - run: uvicorn main:app --reload --port 8001")

    models = ["preprocessor.pkl", "isolation_forest.pkl", "xgboost_fraud.json", "graph_model.pkl"]
    for m in models:
        path = PROJECT_ROOT / "models" / m
        status = "OK" if os.path.exists(path) else "MISSING"
        print(f"Model {m[:20]:20}: {status}")

    print("=" * 40)
    print("Visit http://localhost:8001/docs for API documentation")


if __name__ == "__main__":
    main()
