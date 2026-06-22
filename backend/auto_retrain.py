import json
import logging
import pickle
from datetime import datetime
from pathlib import Path

import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import LabelEncoder
from xgboost import XGBClassifier

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
LOG_DIR = PROJECT_ROOT / "logs"
LOG_DIR.mkdir(exist_ok=True)

logger = logging.getLogger("fraud.retrain")
if not logger.handlers:
    handler = logging.FileHandler(LOG_DIR / "retrain.log", encoding="utf-8")
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s %(message)s"))
    logger.addHandler(handler)
logger.setLevel(logging.INFO)

DATA_PATH = PROJECT_ROOT / "data" / "processed_data.json"
XGB_PATH = PROJECT_ROOT / "models" / "xgboost_fraud.json"
ISO_PATH = PROJECT_ROOT / "models" / "isolation_forest.pkl"

NUMERIC_FEATURES = ["transaction_amt_inr", "spike_ratio", "hour_ist"]
CATEGORY_FEATURES = ["card_type", "card_category"]
BINARY_FEATURES = ["is_spike", "is_odd_hour", "is_round_num", "is_micro_probe"]
ALL_FEATURES = NUMERIC_FEATURES + CATEGORY_FEATURES + BINARY_FEATURES
LABEL_COLUMN = "is_fraud"


def load_data() -> pd.DataFrame:
    if not DATA_PATH.exists():
        raise FileNotFoundError(f"Data file not found: {DATA_PATH}")

    with DATA_PATH.open("r", encoding="utf-8") as f:
        records = json.load(f)

    df = pd.DataFrame(records)
    logger.info("data_loaded rows=%s path=%s", len(df), DATA_PATH)
    return df


def prepare_features(df: pd.DataFrame):
    missing = [col for col in NUMERIC_FEATURES if col not in df.columns]
    if missing:
        raise ValueError(f"Missing required training columns: {', '.join(missing)}")

    df = df.copy()
    df["is_spike"] = (df["spike_ratio"] > 2.0).astype(int)
    df["is_odd_hour"] = (df["hour_ist"].between(0, 5)).astype(int)
    df["is_round_num"] = (df["transaction_amt_inr"] % 1000 == 0).astype(int)
    df["is_micro_probe"] = (df["transaction_amt_inr"] < 10).astype(int)

    available = [col for col in ALL_FEATURES if col in df.columns]
    X = df[available].fillna(0).copy()

    for col in CATEGORY_FEATURES:
        if col in X.columns:
            encoder = LabelEncoder()
            X[col] = encoder.fit_transform(X[col].astype(str))

    y = df[LABEL_COLUMN].astype(int) if LABEL_COLUMN in df.columns else None
    logger.info("features_prepared rows=%s features=%s", len(X), available)
    return X, y


def retrain_xgboost(X: pd.DataFrame, y: pd.Series) -> dict:
    if y.nunique() < 2:
        result = {
            "status": "skipped",
            "reason": "Training labels contain only one class",
            "rows": len(X),
            "fraud_cases": int(y.sum()),
        }
        logger.warning("xgboost_skipped result=%s", result)
        return result

    logger.info("xgboost_retrain_started rows=%s", len(X))
    model = XGBClassifier(
        n_estimators=100,
        max_depth=4,
        learning_rate=0.1,
        eval_metric="logloss",
        random_state=42,
    )
    model.fit(X, y)
    XGB_PATH.parent.mkdir(exist_ok=True)
    model.save_model(str(XGB_PATH))

    result = {
        "status": "success",
        "rows": len(X),
        "fraud_cases": int(y.sum()),
        "path": str(XGB_PATH),
    }
    logger.info("xgboost_retrain_completed result=%s", result)
    return result


def retrain_isolation_forest(X: pd.DataFrame) -> dict:
    logger.info("isolation_forest_retrain_started rows=%s", len(X))
    model = IsolationForest(
        n_estimators=100,
        contamination=0.05,
        random_state=42,
    )
    model.fit(X)
    ISO_PATH.parent.mkdir(exist_ok=True)
    with ISO_PATH.open("wb") as f:
        pickle.dump(model, f)

    result = {"status": "success", "rows": len(X), "path": str(ISO_PATH)}
    logger.info("isolation_forest_retrain_completed result=%s", result)
    return result


def run_retrain() -> dict:
    started_at = datetime.utcnow()
    logger.info("retrain_started started_at=%s", started_at.isoformat())

    df = load_data()
    if len(df) < 50:
        message = f"Not enough data to retrain ({len(df)} rows). Need at least 50."
        result = {
            "status": "skipped",
            "message": message,
            "rows": len(df),
            "started_at": started_at.isoformat(),
            "completed_at": datetime.utcnow().isoformat(),
        }
        logger.warning("retrain_skipped result=%s", result)
        return result

    X, y = prepare_features(df)
    xgboost_result = {"status": "skipped", "reason": f"{LABEL_COLUMN} column not found"}
    if y is not None:
        xgboost_result = retrain_xgboost(X, y)

    isolation_result = retrain_isolation_forest(X)
    completed_at = datetime.utcnow()
    result = {
        "status": "success",
        "message": "Retraining completed",
        "rows": len(df),
        "features": list(X.columns),
        "xgboost": xgboost_result,
        "isolation_forest": isolation_result,
        "started_at": started_at.isoformat(),
        "completed_at": completed_at.isoformat(),
    }
    logger.info("retrain_completed result=%s", result)
    return result


if __name__ == "__main__":
    try:
        run_retrain()
    except Exception:
        logger.error("retrain_failed", exc_info=True)
        raise
