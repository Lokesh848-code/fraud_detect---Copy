# setup_db.py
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

cur.execute("""
    CREATE TABLE IF NOT EXISTS transactions (
        id            SERIAL PRIMARY KEY,
        card_id       VARCHAR(50),
        user_id       VARCHAR(50),
        card_type     VARCHAR(50),
        card_category VARCHAR(50),
        city          VARCHAR(100),
        transaction_amt_inr FLOAT,
        spike_ratio   FLOAT,
        hour_ist      INT,
        is_fraud      INT,
        created_at    TIMESTAMP DEFAULT NOW()
    );
""")

conn.commit()
cur.close()
conn.close()
print("✅ Table created successfully!")
