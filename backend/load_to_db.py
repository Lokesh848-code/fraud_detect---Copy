# load_to_db.py
import json
import psycopg2

from dotenv import load_dotenv
import os

load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

conn = psycopg2.connect(
    dbname=os.getenv("DB_NAME"),
    user=os.getenv("DB_USER"),
    password=os.getenv("DB_PASSWORD"),
    host=os.getenv("DB_HOST"),
    port=os.getenv("DB_PORT")
)
cur = conn.cursor()

from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent

with open(PROJECT_ROOT / "data" / "processed_data.json", "r") as f:
    records = json.load(f)

for row in records:
    cur.execute("""
        INSERT INTO transactions 
        (card_id, user_id, card_type, card_category, city, transaction_amt_inr, spike_ratio, hour_ist, is_fraud)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
    """, (
        row.get("card_id"),
        row.get("user_id"),
        row.get("card_type"),
        row.get("card_category"),
        row.get("city"),
        row.get("transaction_amt_inr"),
        row.get("spike_ratio"),
        row.get("hour_ist"),
        row.get("is_fraud")
    ))

conn.commit()
cur.close()
conn.close()
print(f"✅ {len(records)} transactions loaded into fraud_db!")
