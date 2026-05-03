# auto_retrain.py
# This file retrains your ML models whenever new fraud data is available

import os
import json
import pickle
import logging
from datetime import datetime

import pandas as pd
from xgboost import XGBClassifier
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import LabelEncoder

# ── Setup logging ─────────────────────────────────────────────────
os.makedirs("logs", exist_ok=True)
logging.basicConfig(
    filename="logs/retrain.log",
    level=logging.INFO,
    format="%(asctime)s  %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S"
)

# ── File paths ────────────────────────────────────────────────────
DATA_PATH = "data/processed_data.json"
XGB_PATH  = "models/xgboost_fraud.json"
ISO_PATH  = "models/isolation_forest.pkl"

# ── Features ──────────────────────────────────────────────────────
NUMERIC_FEATURES  = ["transaction_amt_inr", "spike_ratio", "hour_ist"]
CATEGORY_FEATURES = ["card_type", "card_category"]
BINARY_FEATURES   = ["is_spike", "is_odd_hour", "is_round_num", "is_micro_probe"]
ALL_FEATURES      = NUMERIC_FEATURES + CATEGORY_FEATURES + BINARY_FEATURES
LABEL_COLUMN      = "is_fraud"


def load_data() -> pd.DataFrame:
    if not os.path.exists(DATA_PATH):
        raise FileNotFoundError(f"Data file not found: {DATA_PATH}")
    with open(DATA_PATH, "r") as f:
        records = json.load(f)
    df = pd.DataFrame(records)
    logging.info(f"Loaded {len(df)} transactions from {DATA_PATH}")
    return df


def prepare_features(df: pd.DataFrame):
    # Generate binary features from existing data
    df["is_spike"]       = (df["spike_ratio"] > 2.0).astype(int)
    df["is_odd_hour"]    = (df["hour_ist"].between(0, 5)).astype(int)
    df["is_round_num"]   = (df["transaction_amt_inr"] % 1000 == 0).astype(int)
    df["is_micro_probe"] = (df["transaction_amt_inr"] < 10).astype(int)

    # Keep only available columns
    available = [c for c in ALL_FEATURES if c in df.columns]
    X = df[available].fillna(0).copy()

    # Encode category columns
    for col in CATEGORY_FEATURES:
        if col in X.columns:
            le = LabelEncoder()
            X[col] = le.fit_transform(X[col].astype(str))

    y = df[LABEL_COLUMN].astype(int) if LABEL_COLUMN in df.columns else None

    print(f"  📋 Features used: {available}")
    return X, y


def retrain_xgboost(X: pd.DataFrame, y: pd.Series):
    logging.info("Retraining XGBoost...")
    model = XGBClassifier(
        n_estimators=100,
        max_depth=4,
        learning_rate=0.1,
        eval_metric="logloss",
        random_state=42
    )
    model.fit(X, y)
    model.save_model(XGB_PATH)
    fraud_count = int(y.sum())
    logging.info(f"XGBoost retrained — {len(X)} rows, {fraud_count} fraud cases → saved to {XGB_PATH}")
    print(f"  ✅ XGBoost retrained on {len(X)} transactions ({fraud_count} fraud cases)")


def retrain_isolation_forest(X: pd.DataFrame):
    logging.info("Retraining Isolation Forest...")
    model = IsolationForest(
        n_estimators=100,
        contamination=0.05,
        random_state=42
    )
    model.fit(X)
    with open(ISO_PATH, "wb") as f:
        pickle.dump(model, f)
    logging.info(f"Isolation Forest retrained → saved to {ISO_PATH}")
    print(f"  ✅ Isolation Forest retrained → saved")


def run_retrain():
    print(f"\n{'='*50}")
    print(f"  🔄 Auto Retrain started — {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print(f"{'='*50}")
    logging.info("========== Retrain started ==========")

    try:
        print("  📂 Loading data...")
        df = load_data()
        print(f"  📊 Found {len(df)} transactions")

        if len(df) < 50:
            msg = f"Not enough data to retrain ({len(df)} rows). Need at least 50."
            print(f"  ⚠️  {msg}")
            logging.warning(msg)
            return

        print("  🔧 Preparing features...")
        X, y = prepare_features(df)

        print("  🤖 Retraining models...")
        if y is not None:
            retrain_xgboost(X, y)
        else:
            print("  ⚠️  No is_fraud column found — skipping XGBoost")

        retrain_isolation_forest(X)

        logging.info("========== Retrain completed ==========")
        print(f"\n  🎉 All models updated successfully!")
        print(f"{'='*50}\n")

    except Exception as e:
        logging.error(f"Retrain FAILED: {e}")
        print(f"  ❌ Retrain failed: {e}")


if __name__ == "__main__":
    run_retrain()