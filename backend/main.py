from fastapi import FastAPI, Depends, HTTPException, Query, Body, Response, Request, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, ConfigDict, model_validator
from datetime import datetime
from contextlib import asynccontextmanager
import pandas as pd
import os
import logging
import threading
import time
import json
from dotenv import load_dotenv
from auto_retrain import run_retrain
from repositories import retrain_jobs
from rules import IndiaFraudRuleEngine
from decision import FraudDecisionEngine
from explain import explain_fraud
from services.auth import authenticate_user, create_access_token as create_jwt_access_token, decode_access_token
from services.model_registry import ModelRegistry
from database import (
    log_transaction, log_fraud_analysis, log_alert,
    update_user_history, get_user_history, get_recent_transactions,
    get_dashboard_stats, get_alerts, review_alert, get_hourly_stats,
    get_daily_stats, get_high_risk_transactions, get_transaction_by_id,
    get_user_transactions, get_fraud_patterns, get_connection,
    log_analyst_action, review_alert_by_transaction, init_db,
    log_retrain_event, get_retrain_logs
)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(BASE_DIR)
load_dotenv(os.path.join(BASE_DIR, ".env"))
LOG_DIR = os.path.join(PROJECT_ROOT, "logs")
os.makedirs(LOG_DIR, exist_ok=True)
logger = logging.getLogger("fraud.api")
fraud_logger = logging.getLogger("fraud")
if not fraud_logger.handlers:
    handler = logging.FileHandler(os.path.join(LOG_DIR, "backend.log"), encoding="utf-8")
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s %(message)s"))
    fraud_logger.addHandler(handler)
APP_ENV = os.getenv("APP_ENV", "development").lower()
LOG_LEVEL = os.getenv("LOG_LEVEL", "WARNING" if APP_ENV == "production" else "INFO").upper()
logger.setLevel(getattr(logging, LOG_LEVEL, logging.INFO))
fraud_logger.setLevel(getattr(logging, LOG_LEVEL, logging.INFO))

RATE_LIMIT_REQUESTS = int(os.getenv("RATE_LIMIT_REQUESTS", "120"))
RATE_LIMIT_WINDOW_SECONDS = int(os.getenv("RATE_LIMIT_WINDOW_SECONDS", "60"))
_rate_limit_hits: dict[str, list[float]] = {}

# ── JWT Config ────────────────────────────────────────────────────

# ── Demo users ────────────────────────────────────────────────────
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token")

def create_access_token(data: dict) -> str:
    return create_jwt_access_token(data)

def get_current_user(token: str = Depends(oauth2_scheme)) -> dict:
    return decode_access_token(token)

def require_admin(user: dict = Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user

# ── App setup ─────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    retrain_jobs.init_retrain_jobs()
    retrain_jobs.fail_stale_running_jobs()
    yield


app = FastAPI(title="India Fraud Detection API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def request_hardening_middleware(request: Request, call_next):
    start = time.perf_counter()
    client_ip = request.client.host if request.client else "unknown"
    now = time.time()
    hits = [ts for ts in _rate_limit_hits.get(client_ip, []) if now - ts < RATE_LIMIT_WINDOW_SECONDS]
    if len(hits) >= RATE_LIMIT_REQUESTS:
        logger.warning("rate_limit_exceeded ip=%s path=%s", client_ip, request.url.path)
        return JSONResponse(status_code=429, content={"detail": "Rate limit exceeded"})
    hits.append(now)
    _rate_limit_hits[client_ip] = hits[-RATE_LIMIT_REQUESTS:]

    try:
        response = await call_next(request)
    except Exception:
        logger.error("request_failed method=%s path=%s ip=%s", request.method, request.url.path, client_ip, exc_info=True)
        raise

    duration_ms = round((time.perf_counter() - start) * 1000, 2)
    logger.info(
        "request_completed method=%s path=%s status=%s duration_ms=%.2f ip=%s",
        request.method, request.url.path, response.status_code, duration_ms, client_ip,
    )
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    return response

MODELS_DIR = os.path.join(PROJECT_ROOT, 'models')

# ── Load models ───────────────────────────────────────────────────
model_lock = threading.RLock()
retrain_lock = threading.Lock()
model_registry = ModelRegistry(MODELS_DIR)

iso_forest = None
G = degree_centrality = betweenness_centrality = closeness_centrality = None
xgb_model = None
rule_engine = IndiaFraudRuleEngine()
dec_engine = FraudDecisionEngine()

RETRAIN_STATUS = {
    "status": "idle",
    "last_run": None,
    "message": "",
    "started_at": None,
    "completed_at": None,
    "triggered_by": None,
    "details": {},
}


def load_runtime_models() -> None:
    global iso_forest, G, degree_centrality, betweenness_centrality, closeness_centrality, xgb_model

    model_registry.load_all()
    graph_parts = model_registry.get_graph_parts()

    with model_lock:
        iso_forest = model_registry.get_iso()
        xgb_model = model_registry.get_xgb()
        if graph_parts:
            G, degree_centrality, betweenness_centrality, closeness_centrality = graph_parts
        else:
            G, degree_centrality, betweenness_centrality, closeness_centrality = None, {}, {}, {}


def _structured(status: str = "success", data=None, message: str = "") -> dict:
    return {"status": status, "data": data or {}, "message": message}


def _public_retrain_status() -> dict:
    job = retrain_jobs.get_latest_job()
    if not job:
        return {
            "status": "idle",
            "last_run": None,
            "message": "",
            "started_at": None,
            "completed_at": None,
            "triggered_by": None,
            "details": {},
        }
    details = job.get("details") or "{}"
    try:
        parsed_details = json.loads(details) if isinstance(details, str) else details
    except json.JSONDecodeError:
        parsed_details = {"raw": details}
    return {
        "job_id": job.get("id"),
        "status": job.get("status"),
        "last_run": _iso(job.get("started_at") or job.get("created_at")),
        "message": job.get("message") or "",
        "started_at": _iso(job.get("started_at")),
        "completed_at": _iso(job.get("completed_at")),
        "triggered_by": job.get("triggered_by"),
        "details": parsed_details or {},
    }


def _set_retrain_status(**updates) -> None:
    with retrain_lock:
        RETRAIN_STATUS.update(updates)


def _iso(value) -> str | None:
    if value is None:
        return None
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return str(value)


def _run_retrain_background(job_id: int, triggered_by: str) -> None:
    logger.info("retrain_started job_id=%s triggered_by=%s", job_id, triggered_by)

    try:
        result = run_retrain()
        load_runtime_models()
        status = "success" if result.get("status") in {"success", "skipped"} else result.get("status", "success")
        message = result.get("message", "Retraining completed")
        job = retrain_jobs.complete_job(
            job_id=job_id,
            status=status,
            message=message,
            details=json.dumps(result, default=str),
        )
        log_retrain_event(
            status=status,
            message=message,
            triggered_by=triggered_by,
            started_at=_iso(job.get("started_at")),
            completed_at=_iso(job.get("completed_at")),
            details=result,
        )
        logger.info("retrain_finished job_id=%s status=%s triggered_by=%s", job_id, status, triggered_by)
    except Exception as exc:
        message = str(exc)
        job = retrain_jobs.complete_job(
            job_id=job_id,
            status="failed",
            message=message,
            details=json.dumps({"error": message}, default=str),
        )
        try:
            log_retrain_event(
                status="failed",
                message=message,
                triggered_by=triggered_by,
                started_at=_iso(job.get("started_at")),
                completed_at=_iso(job.get("completed_at")),
                details={"error": message},
            )
        except Exception:
            logger.error("retrain_event_log_failed", exc_info=True)
        logger.error("retrain_failed job_id=%s triggered_by=%s", job_id, triggered_by, exc_info=True)


load_runtime_models()

# ── Feature columns ───────────────────────────────────────────────
MODEL_FEATURES = [
    "transaction_amt_inr", "spike_ratio", "hour_ist",
    "card_type", "card_category",
    "is_spike", "is_odd_hour", "is_round_num", "is_micro_probe"
]

# ── Pydantic models ───────────────────────────────────────────────
class Transaction(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    user_id: str
    card_id: str
    transaction_amt_inr: float = Field(..., ge=0)
    hour_ist: int = Field(..., ge=0, le=23)
    spike_ratio: float = 1.0
    avg_30d: float = 3500.0
    card_type: str = "visa"
    card_category: str = "debit"
    p_emaildomain: str = "gmail.com"
    product_cd: str = "W"
    is_spike: int = 0
    is_odd_hour: int = 0
    is_round_num: int = 0
    is_micro_probe: int = 0
    city: str = ""
    sender_name: str = ""
    sender_handle: str = ""
    receiver_name: str = ""
    payment_method: str = "UPI"
    scenario_type: str = ""
    scenario_label: str = ""
    timestamp: str | None = None

    @model_validator(mode="before")
    @classmethod
    def accept_legacy_feature_names(cls, data):
        if not isinstance(data, dict):
            return data
        aliases = {
            "TransactionAmt_INR": "transaction_amt_inr",
            "hour_IST": "hour_ist",
            "card4": "card_type",
            "card6": "card_category",
            "P_emaildomain": "p_emaildomain",
            "ProductCD": "product_cd",
            "txn_type": "payment_method",
        }
        normalized = dict(data)
        for legacy_key, snake_key in aliases.items():
            if legacy_key in normalized and snake_key not in normalized:
                normalized[snake_key] = normalized[legacy_key]
        return normalized

    @property
    def TransactionAmt_INR(self) -> float:
        return self.transaction_amt_inr

    @property
    def hour_IST(self) -> int:
        return self.hour_ist

    @property
    def card4(self) -> str:
        return self.card_type

    @property
    def card6(self) -> str:
        return self.card_category

class AnalystAction(BaseModel):
    action  : str
    reviewer: str = "analyst"
    notes   : str = ""

class InjectPayload(BaseModel):
    type: str = "normal"

class ActionPayload(BaseModel):
    action: str
    txn_id: str

# ── Helpers ───────────────────────────────────────────────────────
def build_model_input(txn: Transaction) -> pd.DataFrame:
    from sklearn.preprocessing import LabelEncoder
    card_type_enc = LabelEncoder().fit(["visa", "mastercard", "rupay", "amex"]).transform(
        [txn.card_type if txn.card_type in ["visa", "mastercard", "rupay", "amex"] else "visa"]
    )[0]
    card_category_enc = LabelEncoder().fit(["debit", "credit"]).transform(
        [txn.card_category if txn.card_category in ["debit", "credit"] else "debit"]
    )[0]
    return pd.DataFrame([[
        txn.transaction_amt_inr,
        txn.spike_ratio,
        txn.hour_ist,
        card_type_enc,
        card_category_enc,
        1 if txn.spike_ratio > 2.0 else 0,
        1 if 0 <= txn.hour_ist <= 5 else 0,
        1 if txn.transaction_amt_inr % 1000 == 0 else 0,
        1 if txn.transaction_amt_inr < 10 else 0,
    ]], columns=MODEL_FEATURES)

def get_graph_risk(user_id: str) -> float:
    """
    Returns a graph-based risk score (0.0 – 1.0) for the given user_id.
 
    Handles multiple ID formats that the simulation may send:
      - Plain integer string:  "1000", "13926"
      - USR_ prefixed:         "USR_1000", "USR_4821"
 
    Falls back to a neutral 0.15 (not 0.0) when the user is not in the
    graph — so it contributes a small non-zero signal rather than silently
    disappearing from the combined score.
    """
    # Normalise: strip USR_ prefix if present
    uid = str(user_id).upper().replace("USR_", "").strip()

    if not G:
        logger.warning("graph_model_unavailable user_id=%s", user_id)
        return 0.15
 
    # Try plain integer key first (how graph_model.py stores nodes)
    if uid in G:
        node_uid = uid
    # Try with leading zeros stripped
    elif uid.lstrip("0") in G:
        node_uid = uid.lstrip("0")
    else:
        # User not in graph — return small neutral score, not 0.0
        # This prevents graph score always being 0 for new/unknown users
        return 0.15
 
    base_risk        = float(G.nodes[node_uid].get("base_risk", 0.15))
    degree_risk      = float(degree_centrality.get(node_uid, 0.0))
    betweenness_risk = float(betweenness_centrality.get(node_uid, 0.0))
    closeness_risk   = float(closeness_centrality.get(node_uid, 0.0))
 
    graph_score = (
        degree_risk      * 0.4 +
        betweenness_risk * 0.3 +
        closeness_risk   * 0.3
    )
    final = min(base_risk * 0.7 + graph_score * 0.3, 1.0)
    return round(final, 3)
 

def run_analyze(txn: Transaction, user: dict) -> dict:
    """Core analysis pipeline shared by /analyze-transaction and /api/inject"""
    txn_dict = txn.model_dump()
    logger.info(
        "transaction_received user_id=%s card_id=%s amount=%.2f scenario=%s",
        txn.user_id, txn.card_id, txn.transaction_amt_inr, txn.scenario_type,
    )

    user_hist = get_user_history(txn.user_id, txn.card_id)
    if not user_hist:
        user_hist = {"avg_30d": txn.avg_30d, "txn_last_1hr": 0, "usual_city": ""}

    rule_out    = rule_engine.evaluate(txn_dict, user_hist)
    model_input = build_model_input(txn)
    if xgb_model is not None:
        ml_score = float(xgb_model.predict_proba(model_input)[0][1])
    else:
        logger.error("xgboost_unavailable_using_neutral_score user_id=%s", txn.user_id)
        ml_score = 0.5

    if iso_forest is not None:
        iso_raw = float(iso_forest.score_samples(model_input)[0])
    else:
        logger.error("isolation_forest_unavailable_using_neutral_score user_id=%s", txn.user_id)
        iso_raw = 0.0
    graph_score = get_graph_risk(txn.user_id)

    result = dec_engine.decide(rule_out, ml_score, graph_score, "")
    explanation = explain_fraud(txn_dict, rule_out["rules_fired"], result["risk_score"] * 100)
    result["explanation"] = explanation

    try:
        txn_id = log_transaction(
            user_id=txn.user_id, card_id=txn.card_id,
            amount=txn.transaction_amt_inr, hour_ist=txn.hour_ist,
            spike_ratio=txn.spike_ratio, card_type=txn.card_type,
            card_category=txn.card_category, city=txn.city,
            sender_name=txn.sender_name, sender_handle=txn.sender_handle,
            receiver_name=txn.receiver_name, payment_method=txn.payment_method,
            scenario_type=txn.scenario_type, scenario_label=txn.scenario_label,
            timestamp=txn.timestamp
        )
        log_fraud_analysis(
            txn_id=txn_id, risk_score=result["risk_score"],
            action=result["action"], ml_score=result["ml_score"],
            graph_score=result["graph_score"], rule_score=rule_out["rule_score"],
            rules_fired=result["rules_fired"], explanation=explanation
        )
    except Exception as exc:
        logger.exception("critical_db_write_failed user_id=%s card_id=%s", txn.user_id, txn.card_id)
        raise HTTPException(status_code=503, detail=f"Transaction could not be stored: {exc}")

    if result["action"] in ["BLOCK", "HOLD_FOR_CONFIRMATION"]:
        try:
            log_alert(
                txn_id=txn_id, alert_type=result["action"],
                severity="HIGH" if result["action"] == "BLOCK" else "MEDIUM"
            )
        except Exception:
            logger.exception("noncritical_alert_write_failed txn_id=%s", txn_id)

    try:
        update_user_history(
            user_id=txn.user_id, card_id=txn.card_id,
            avg_30d=txn.avg_30d, city=txn.city,
            is_fraud=(result["action"] == "BLOCK"),
            risk_score=result["risk_score"]
        )
    except Exception:
        logger.exception("noncritical_user_history_write_failed txn_id=%s", txn_id)

    for rule_name in result["rules_fired"]:
        for rule in _rules_store.values():
            if rule["name"] == rule_name:
                rule["triggered_count"] = int(rule.get("triggered_count", 0)) + 1
                rule["last_triggered"] = datetime.utcnow().isoformat()
                break

    # Map action to frontend format
    action_map = {
        "ALLOW":                "ALLOW",
        "HOLD_FOR_CONFIRMATION": "HOLD",
        "BLOCK":                "BLOCK"
    }
    mapped_action = action_map.get(result["action"], result["action"])
    amt           = txn.transaction_amt_inr
    rules_fired   = result["rules_fired"]
 
    # rule_score comes from rule_out (return of rule_engine.evaluate),
    # NOT from result (return of dec_engine.decide) — that was the bug.
    rule_score_val = rule_out["rule_score"]   # ← FIX: was result["rule_score"]
    ml_score_val   = result["ml_score"]
    graph_score_val= result["graph_score"]
 
    response_payload = {
        "txn_id":          str(txn_id),
        "timestamp":       txn.timestamp or datetime.utcnow().isoformat(),
        "sender_id":       txn.user_id,
        "sender_name":     txn.sender_name  or txn.user_id,
        "sender_handle":   txn.sender_handle or txn.user_id,
        "receiver_id":     txn.card_id,
        "receiver_name":   txn.receiver_name or txn.card_id,
        "receiver_handle": txn.receiver_name or txn.card_id,
        "amount":          amt,
        "method":          txn.payment_method,
        "city":            txn.city,
        "action":          mapped_action,
        "risk_score":      result["risk_score"],
        "rule_score":      rule_score_val,           # ← FIX
        "ml_score":        ml_score_val,
        "graph_score":     graph_score_val,
        "rules_fired":     rules_fired,
        "explanation":     explanation,
        "verdict":         f"{mapped_action} — {txn.scenario_label or 'Transaction'}",
        "card_type":       txn.card_type,
        "signals": {
            "velocity":  min(int(rule_score_val * 100), 99),   # ← FIX
            "amount":    min(int(ml_score_val   * 100), 99),
            "geo":       min(int(graph_score_val* 100), 99),
            "behaviour": min(int(ml_score_val   * 100), 99),
            "network":   min(int(graph_score_val* 100), 99),
        },
        "compliance": {
            "pmla": amt >= 50000 or result["action"] == "BLOCK",
            "str":  result["action"] != "ALLOW",
            "kyc":  "new_location" in rules_fired or result["action"] == "BLOCK",
        },
        "transaction_id": txn_id,
    }
    logger.info(
        "api_response_sent txn_id=%s action=%s risk=%.3f",
        txn_id, mapped_action, result["risk_score"],
    )
    return response_payload


# ════════════════════════════════════════════════════════════════
# AUTH ENDPOINT (public)
# ════════════════════════════════════════════════════════════════
@app.post("/token")
def login(form: OAuth2PasswordRequestForm = Depends()):
    user = authenticate_user(form.username, form.password)
    if not user:
        logger.warning("login_failed username=%s", form.username)
        raise HTTPException(status_code=401, detail="Incorrect username or password")
    token = create_access_token({"sub": user["username"], "role": user["role"]})
    logger.info("login_success username=%s role=%s", user["username"], user["role"])
    return {"access_token": token, "token_type": "bearer"}


# ════════════════════════════════════════════════════════════════
# PUBLIC ENDPOINTS
# ════════════════════════════════════════════════════════════════
@app.get("/")
def root():
    return {"status": "India Fraud Detection API running"}

@app.get("/health")
def health():
    models = model_registry.health()
    degraded = model_registry.is_degraded()
    return {
        "status": "degraded" if degraded else "ok",
        "models": models,
        "database": "configured",
        "retrain": retrain_jobs.get_latest_job(),
    }


# ════════════════════════════════════════════════════════════════
# ORIGINAL PROTECTED ENDPOINTS
# ════════════════════════════════════════════════════════════════
@app.get("/stats")
def stats(user: dict = Depends(get_current_user)):
    return get_dashboard_stats()

@app.get("/transactions")
def transactions(limit: int = 50, user: dict = Depends(get_current_user)):
    return get_recent_transactions(limit)

@app.get("/users")
def users_alias(user: dict = Depends(require_admin)):
    return get_users(user)

@app.get("/dashboard-data")
def dashboard_data(limit: int = 40, user: dict = Depends(get_current_user)):
    return {
        "stats": api_stats(user),
        "transactions": api_transactions(limit, user),
        "hourly": api_volume_hourly(user),
        "daily": api_trend_daily(user),
        "users": get_users(user) if user.get("role") == "admin" else [],
    }

@app.get("/alerts")
def alerts(unreviewed_only: bool = False, user: dict = Depends(require_admin)):
    try:
        return _structured("success", {"alerts": get_alerts(unreviewed_only)}, "Alerts fetched")
    except Exception as exc:
        logger.error("alerts_fetch_failed", exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to fetch alerts") from exc

@app.get("/api/alerts")
def api_alerts(unreviewed_only: bool = False, user: dict = Depends(require_admin)):
    try:
        return _structured("success", {"alerts": get_alerts(unreviewed_only)}, "Alerts fetched")
    except Exception as exc:
        logger.error("api_alerts_fetch_failed", exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to fetch alerts") from exc

@app.post("/alerts/{alert_id}/review")
def review_alert_endpoint(alert_id: int, payload: dict = Body(default={}),
                          user: dict = Depends(require_admin)):
    try:
        reviewer = payload.get("reviewer") or user["username"]
        notes = payload.get("notes") or ""
        affected_rows = review_alert(alert_id, reviewer, notes)
        if not affected_rows:
            raise HTTPException(status_code=404, detail=f"Alert {alert_id} not found")
        logger.info("alert_review_response alert_id=%s reviewer=%s", alert_id, reviewer)
        return _structured(
            "success",
            {"alert_id": alert_id, "reviewed_by": reviewer, "affected_rows": affected_rows},
            f"Alert {alert_id} reviewed",
        )
    except Exception as exc:
        if isinstance(exc, HTTPException):
            raise
        logger.error("alert_review_endpoint_failed alert_id=%s", alert_id, exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to review alert") from exc

@app.post("/api/alerts/{alert_id}/review")
def api_review_alert_endpoint(alert_id: int, payload: dict = Body(default={}),
                              user: dict = Depends(require_admin)):
    return review_alert_endpoint(alert_id, payload, user)

@app.post("/analyze-transaction")
def analyze(txn: Transaction, user: dict = Depends(get_current_user)):
    return run_analyze(txn, user)

@app.get("/api/hourly-stats")
def hourly_stats(user: dict = Depends(get_current_user)):
    return get_hourly_stats()

@app.get("/api/daily-stats")
def daily_stats(user: dict = Depends(get_current_user)):
    return get_daily_stats()

@app.get("/api/high-risk")
def high_risk(limit: int = 20, user: dict = Depends(get_current_user)):
    return get_high_risk_transactions(limit)

@app.get("/api/transaction/{txn_id}")
def get_transaction(txn_id: int, user: dict = Depends(get_current_user)):
    result = get_transaction_by_id(txn_id)
    if result:
        return result
    raise HTTPException(status_code=404, detail="Transaction not found")

@app.post("/api/transaction/{txn_id}/action")
def transaction_action(txn_id: int, action_request: AnalystAction,
                       user: dict = Depends(get_current_user)):
    action = action_request.action.strip().upper()
    action_map = {"BLOCK": "BLOCK", "REAUTH": "REAUTH", "APPROVE": "APPROVE"}

    if action not in action_map:
        raise HTTPException(status_code=400, detail="Unsupported analyst action")

    log_analyst_action(
        txn_id=txn_id, action=action_map[action],
        reviewer=action_request.reviewer, notes=action_request.notes
    )

    if action in {"BLOCK", "APPROVE"}:
        review_alert_by_transaction(
            txn_id=txn_id, reviewed_by=action_request.reviewer,
            notes=action_request.notes or f"{action.title()} action recorded by analyst"
        )

    return {
        "status": "ok",
        "transaction_id": txn_id,
        "action": action_map[action],
        "message": f"Analyst action {action_map[action]} recorded"
    }

@app.get("/api/user/{user_id}/transactions")
def get_user_txns(user_id: str, limit: int = 20, user: dict = Depends(get_current_user)):
    return get_user_transactions(user_id, limit)

@app.get("/api/patterns")
def fraud_patterns(user: dict = Depends(get_current_user)):
    return get_fraud_patterns()

@app.get("/api/users")
def get_users(user: dict = Depends(require_admin)):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT user_id, card_id, avg_30d, usual_city, total_transactions,
               fraud_count, risk_score_avg, last_transaction
        FROM user_history
        ORDER BY total_transactions DESC
        LIMIT 100
    ''')
    rows = cursor.fetchall()
    conn.close()
    return [dict(row) for row in rows]

@app.get("/api/transactions/filter")
def filter_transactions(
    from_date : str   = Query(None),
    to_date   : str   = Query(None),
    action    : str   = Query(None),
    city      : str   = Query(None),
    min_amount: float = Query(None),
    max_amount: float = Query(None),
    limit     : int   = Query(100),
    user: dict = Depends(get_current_user)
):
    import json as json_lib
    conn   = get_connection()
    cursor = conn.cursor()
    query  = """
        SELECT t.*, fa.risk_score, fa.action, fa.ml_score,
               fa.graph_score, fa.rule_score, fa.rules_fired, fa.explanation
        FROM transactions t
        LEFT JOIN fraud_analysis fa ON t.id = fa.transaction_id
        WHERE 1=1
    """
    params = []
    if from_date:
        query += " AND date(t.timestamp) >= ?"
        params.append(from_date)
    if to_date:
        query += " AND date(t.timestamp) <= ?"
        params.append(to_date)
    if action:
        query += " AND fa.action = ?"
        params.append(action.upper())
    if city:
        query += " AND t.city LIKE ?"
        params.append(f"%{city}%")
    if min_amount is not None:
        query += " AND t.transaction_amt_inr >= ?"
        params.append(min_amount)
    if max_amount is not None:
        query += " AND t.transaction_amt_inr <= ?"
        params.append(max_amount)
    query += " ORDER BY t.timestamp DESC LIMIT ?"
    params.append(limit)
    cursor.execute(query, params)
    rows = cursor.fetchall()
    conn.close()
    results = []
    for row in rows:
        d = dict(row)
        if d.get("rules_fired"):
            try:
                d["rules_fired"] = json_lib.loads(d["rules_fired"])
            except:
                d["rules_fired"] = []
        results.append(d)
    return {"total": len(results), "transactions": results}

@app.get("/api/stats/cities")
def city_stats(user: dict = Depends(get_current_user)):
    conn   = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT
            t.city,
            COUNT(*) as total_transactions,
            SUM(CASE WHEN fa.action = 'BLOCK' THEN 1 ELSE 0 END) as blocked,
            SUM(CASE WHEN fa.action = 'HOLD_FOR_CONFIRMATION' THEN 1 ELSE 0 END) as held,
            SUM(CASE WHEN fa.action = 'ALLOW' THEN 1 ELSE 0 END) as allowed,
            ROUND(AVG(fa.risk_score), 3) as avg_risk,
            ROUND(SUM(CASE WHEN fa.action = 'BLOCK' THEN t.transaction_amt_inr ELSE 0 END), 2) as blocked_amount,
            ROUND(
                SUM(CASE WHEN fa.action = 'BLOCK' THEN 1 ELSE 0 END) * 100.0 /
                NULLIF(COUNT(*), 0), 2
            ) as fraud_rate
        FROM transactions t
        LEFT JOIN fraud_analysis fa ON t.id = fa.transaction_id
        WHERE t.city IS NOT NULL AND t.city != ''
        GROUP BY t.city
        ORDER BY blocked DESC, total_transactions DESC
        LIMIT 20
    """)
    rows = cursor.fetchall()
    conn.close()
    return [dict(row) for row in rows]

@app.post("/api/admin/retrain")
def trigger_retrain(background_tasks: BackgroundTasks, user: dict = Depends(require_admin)):
    try:
        running_job = retrain_jobs.get_running_job()
        if running_job:
            logger.info("retrain_start_rejected reason=already_running user=%s", user["username"])
            raise HTTPException(status_code=409, detail="Retrain already in progress")

        job = retrain_jobs.create_running_job(user["username"])
        if not job:
            raise HTTPException(status_code=409, detail="Retrain already in progress")

        logger.info("retrain_job_created job_id=%s triggered_by=%s", job["id"], user["username"])
        background_tasks.add_task(_run_retrain_background, job["id"], user["username"])
        return _structured(
            "success",
            {"retrain_status": _public_retrain_status()},
            "Retraining started in background",
        )
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("retrain_endpoint_failed", exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to start retraining") from exc


@app.get("/api/admin/retrain-status")
def retrain_status(user: dict = Depends(require_admin)):
    try:
        return _structured(
            "success",
            {
                "retrain_status": _public_retrain_status(),
                "logs": get_retrain_logs(limit=10),
            },
            "Retrain status fetched",
        )
    except Exception as exc:
        logger.error("retrain_status_failed", exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to fetch retrain status") from exc

@app.get("/api/admin/model-status")
def model_status(user: dict = Depends(require_admin)):
    try:
        models = {
            "xgboost":          os.path.join(MODELS_DIR, "xgboost_fraud.json"),
            "isolation_forest": os.path.join(MODELS_DIR, "isolation_forest.pkl"),
            "graph_model":      os.path.join(MODELS_DIR, "graph_model.pkl"),
            "preprocessor":     os.path.join(MODELS_DIR, "preprocessor.pkl"),
        }
        status = {}
        for name, path in models.items():
            if os.path.exists(path):
                stat = os.stat(path)
                status[name] = {
                    "exists":        True,
                    "size_kb":       round(stat.st_size / 1024, 1),
                    "last_modified": datetime.fromtimestamp(stat.st_mtime).isoformat()
                }
            else:
                status[name] = {"exists": False}

        data = {
            "models":        status,
            "last_retrain":  _public_retrain_status().get("completed_at"),
            "retrain_status": _public_retrain_status(),
            "features":      MODEL_FEATURES,
            "feature_count": len(MODEL_FEATURES)
        }
        logger.info("model_status_sent user=%s", user["username"])
        return _structured("success", data, "Model status fetched")
    except Exception as exc:
        logger.error("model_status_failed", exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to fetch model status") from exc

@app.get("/admin/model-status")
def admin_model_status_alias(user: dict = Depends(require_admin)):
    return model_status(user)


@app.post("/admin/retrain")
def admin_retrain_alias(background_tasks: BackgroundTasks, user: dict = Depends(require_admin)):
    return trigger_retrain(background_tasks, user)


@app.get("/admin/retrain-status")
def admin_retrain_status_alias(user: dict = Depends(require_admin)):
    return retrain_status(user)


# ════════════════════════════════════════════════════════════════
# FRONTEND ALIAS ENDPOINTS
# Maps Next.js frontend URLs → existing backend logic
# ════════════════════════════════════════════════════════════════

# Alias 1 — /api/stats
@app.get("/api/stats")
def api_stats(user: dict = Depends(get_current_user)):
    raw = get_dashboard_stats()
    return {
        "processed":           raw.get("total_transactions", 0),
        "processed_trend":     2.4,
        "blocked":             raw.get("blocked_count", 0),
        "blocked_trend":       -1.2,
        "under_review":        raw.get("hold_count", 0),
        "under_review_trend":  0.8,
        "capital_saved":       raw.get("blocked_amount", 0),
        "capital_saved_trend": 3.1,
    }

# Alias 2 — /api/transactions
@app.get("/api/transactions")
def api_transactions(limit: int = 40, user: dict = Depends(get_current_user)):
    import json as j
    rows   = get_recent_transactions(limit)
    result = []
    action_map = {
        "ALLOW": "ALLOW",
        "HOLD_FOR_CONFIRMATION": "HOLD",
        "BLOCK": "BLOCK"
    }
    for row in rows:
        rules = row.get("rules_fired", [])
        if isinstance(rules, str):
            try:
                rules = j.loads(rules)
            except:
                rules = []
        risk  = float(row.get("risk_score") or 0)
        ml    = float(row.get("ml_score") or 0)
        graph = float(row.get("graph_score") or 0)
        rule  = float(row.get("rule_score") or 0)
        amt   = float(row.get("transaction_amt_inr") or 0)
        act   = action_map.get(row.get("action", "ALLOW"), "ALLOW")
        result.append({
            "txn_id":          str(row.get("id", "")),
            "timestamp":       str(row.get("timestamp", "")),
            "sender_id":       str(row.get("user_id", "")),
            "sender_name":     row.get("sender_name") or row.get("user_id", ""),
            "sender_handle":   row.get("sender_handle") or row.get("user_id", ""),
            "receiver_id":     str(row.get("card_id", "")),
            "receiver_name":   row.get("receiver_name") or row.get("card_id", ""),
            "receiver_handle": row.get("receiver_name") or row.get("card_id", ""),
            "amount":          amt,
            "method":          row.get("payment_method", "UPI"),
            "city":            row.get("city", ""),
            "action":          act,
            "risk_score":      risk,
            "rule_score":      rule,
            "ml_score":        ml,
            "graph_score":     graph,
            "rules_fired":     rules,
            "explanation":     row.get("explanation", ""),
            "verdict":         act,
            "card_type":       row.get("card_type", "visa"),
            "signals": {
                "velocity":  min(int(rule * 100), 99),
                "amount":    min(int(ml * 100), 99),
                "geo":       min(int(graph * 100), 99),
                "behaviour": min(int(ml * 100), 99),
                "network":   min(int(graph * 100), 99),
            },
            "compliance": {
                "pmla": amt >= 50000 or row.get("action") == "BLOCK",
                "str":  row.get("action") != "ALLOW",
                "kyc":  "new_location" in rules or row.get("action") == "BLOCK",
            },
        })
    return result

# Alias 3 — /api/volume/hourly
@app.get("/api/volume/hourly")
def api_volume_hourly(user: dict = Depends(get_current_user)):
    data = get_hourly_stats()
    return [
        {
            "hour":   f"{int(row['hour']):02d}:00",
            "volume": row.get("transaction_count", 0),
            "fraud":  row.get("blocked_count", 0),
        }
        for row in data
    ]

# Alias 4 — /api/trend/daily
@app.get("/api/trend/daily")
def api_trend_daily(user: dict = Depends(get_current_user)):
    data = get_daily_stats()
    return [
        {
            "date":         row.get("date", ""),
            "transactions": row.get("transaction_count", 0),
            "blocked":      row.get("blocked_count", 0),
        }
        for row in data
    ]

# Alias 5 — /api/cities
@app.get("/api/cities")
def api_cities(user: dict = Depends(get_current_user)):
    conn   = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT
            t.city,
            COUNT(*) as transactions,
            ROUND(
                SUM(CASE WHEN fa.action = 'BLOCK' THEN 1 ELSE 0 END) * 100.0 /
                NULLIF(COUNT(*), 0), 2
            ) as fraud_rate
        FROM transactions t
        LEFT JOIN fraud_analysis fa ON t.id = fa.transaction_id
        WHERE t.city IS NOT NULL AND t.city != ''
        GROUP BY t.city
        ORDER BY fraud_rate DESC
        LIMIT 10
    """)
    rows = cursor.fetchall()
    conn.close()
    return [dict(row) for row in rows]

# Alias 6 — /api/models
@app.get("/api/models")
def api_models(user: dict = Depends(get_current_user)):
    return [
        {
            "name": name,
            "size_kb": state.get("size_kb"),
            "loaded_at": state.get("loaded_at"),
            "status": "ready" if state.get("loaded") else "missing",
            "error": state.get("error"),
        }
        for name, state in model_registry.health().items()
    ]

# Alias 7 — /api/health
@app.get("/api/health")
def api_health():
    db_status = "OK"
    try:
        conn = get_connection()
        conn.execute("SELECT 1")
        conn.close()
    except Exception:
        logger.exception("health_database_check_failed")
        db_status = "DEGRADED"
    model_health = model_registry.health()
    degraded = model_registry.is_degraded()
    return {
        "api": "OK",
        "database": db_status,
        "llm": "DEGRADED",
        "status": "operational" if db_status == "OK" and not degraded else "degraded",
        "uptime_pct": 99.95,
        "latency_p50_ms": 42,
        "latency_p99_ms": 140,
        "requests_per_min": 0,
        "error_rate": 0.0,
        "models": model_health,
    }

# Alias 8 — /api/inject
@app.post("/api/inject")
def api_inject(payload: InjectPayload, user: dict = Depends(get_current_user)):
    scenarios = {
        "jamtara": Transaction(
            user_id="USR7001", card_id="7811",
            transaction_amt_inr=125000, hour_ist=2,
            spike_ratio=18.5, avg_30d=4000,
            card_type="visa", card_category="debit",
            city="Jamtara", sender_name="Anita Patel",
            sender_handle="anita@paytm",
            receiver_name="unknown_beneficiary@upi",
            payment_method="UPI",
            scenario_type="jamtara", scenario_label="Jamtara Vishing"
        ),
        "simswap": Transaction(
            user_id="USR9105", card_id="1107",
            transaction_amt_inr=250000, hour_ist=1,
            spike_ratio=22.0, avg_30d=8000,
            card_type="visa", card_category="credit",
            city="Mumbai", sender_name="Farhan Qureshi",
            sender_handle="farhan@paytm",
            receiver_name="new-device-beneficiary@upi",
            payment_method="NEFT",
            scenario_type="simswap", scenario_label="SIM Swap Attack"
        ),
        "smurf": Transaction(
            user_id="USR8200", card_id="5521",
            transaction_amt_inr=49000, hour_ist=14,
            spike_ratio=12.0, avg_30d=3000,
            card_type="rupay", card_category="debit",
            city="Delhi", sender_name="Vijay Singh",
            sender_handle="vijay@oksbi",
            receiver_name="split-transfer@upi",
            payment_method="IMPS",
            scenario_type="smurf", scenario_label="Smurfing"
        ),
        "mule": Transaction(
            user_id="USR6503", card_id="4408",
            transaction_amt_inr=85000, hour_ist=10,
            spike_ratio=8.5, avg_30d=5000,
            card_type="mastercard", card_category="debit",
            city="Bengaluru", sender_name="Deepa Menon",
            sender_handle="deepa@okhdfcbank",
            receiver_name="linked-mule@upi",
            payment_method="UPI",
            scenario_type="mule", scenario_label="Mule Account"
        ),
        "suspicious": Transaction(
            user_id="USR5001", card_id="9911",
            transaction_amt_inr=75000, hour_ist=3,
            spike_ratio=9.0, avg_30d=6000,
            card_type="mastercard", card_category="credit",
            city="Hyderabad", sender_name="Ravi Shankar",
            sender_handle="ravi@okaxis",
            receiver_name="temp-wallet@ybl",
            payment_method="UPI",
            scenario_type="suspicious", scenario_label="Suspicious Pattern"
        ),
        "normal": Transaction(
            user_id="USR1001", card_id="4321",
            transaction_amt_inr=3500, hour_ist=14,
            spike_ratio=1.1, avg_30d=3500,
            card_type="visa", card_category="debit",
            city="Chennai", sender_name="Ramesh Kumar",
            sender_handle="ramesh@upi",
            receiver_name="A1 Grocers@upi",
            payment_method="UPI",
            scenario_type="legit", scenario_label="Legitimate Transaction"
        ),
    }
    scenarios["sim_swap"] = scenarios["simswap"]
    scenarios["takeover"] = scenarios["simswap"]
    scenarios["phish"] = scenarios["suspicious"]
    txn = scenarios.get(payload.type, scenarios["normal"])
    return run_analyze(txn, user)

# Alias 9 — /api/action
@app.post("/api/action")
def api_action(payload: ActionPayload, user: dict = Depends(get_current_user)):
    try:
        txn_id = int(payload.txn_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid transaction id")
    action = payload.action.strip().upper()
    action_request = AnalystAction(
        action="REAUTH" if action == "RE-AUTH" else action,
        reviewer=user["username"],
        notes=""
    )
    return transaction_action(txn_id, action_request, user)

# ── In-memory rule store (persists for process lifetime) ─────────
_RULE_DESCRIPTIONS = {
    "spike_over_10x":         "Block transactions exceeding 10x the user's 30-day average spend",
    "odd_hour_IST":           "Flag transactions occurring between 1–5 AM IST (high-risk window)",
    "round_large_amount":     "Review large round-number amounts ≥₹50,000 divisible by 1,000",
    "rapid_transactions":     "Block when ≥5 transactions occur within the last hour from one account",
    "micro_probe":            "Detect card-testing micro-probes: transactions ≤₹2",
    "new_location":           "Flag transactions from a city not matching the user's usual city",
    "high_spike_ratio":       "Block transactions with a spike ratio >15x above baseline",
    "upi_limit_breach":       "Block UPI transfers exceeding the RBI ₹1,00,000 per-transaction limit",
    "rtgs_below_minimum":     "Flag RTGS transactions below the ₹2,00,000 RBI minimum threshold",
    "imps_night_large":       "Review large IMPS transfers (>₹50,000) initiated between 11 PM–5 AM",
    "suspicious_round_crore": "Block suspiciously round crore-level amounts (₹10L/₹25L/₹50L/₹1Cr)",
}

_RULE_ACTIONS = {
    "spike_over_10x": "block", "odd_hour_IST": "review", "round_large_amount": "review",
    "rapid_transactions": "block", "micro_probe": "review", "new_location": "review",
    "high_spike_ratio": "block", "upi_limit_breach": "block", "rtgs_below_minimum": "review",
    "imps_night_large": "review", "suspicious_round_crore": "block",
}

_RULE_CONDITIONS = {
    "spike_over_10x":         "amount > avg_30d * 10",
    "odd_hour_IST":           "hour_IST BETWEEN 1 AND 5",
    "round_large_amount":     "amount >= 50000 AND amount % 1000 == 0",
    "rapid_transactions":     "txn_last_1hr >= 5",
    "micro_probe":            "amount <= 2",
    "new_location":           "city != usual_city AND usual_city != ''",
    "high_spike_ratio":       "spike_ratio > 15",
    "upi_limit_breach":       "method == 'UPI' AND amount > 100000",
    "rtgs_below_minimum":     "method == 'RTGS' AND amount < 200000 AND amount > 50000",
    "imps_night_large":       "method == 'IMPS' AND amount > 50000 AND (hour_IST >= 23 OR hour_IST <= 5)",
    "suspicious_round_crore": "amount IN [1000000, 2500000, 5000000, 10000000]",
}

# Build initial in-memory store from rule engine
_rules_store: dict = {}
def _init_rules_store():
    from database import get_connection
    import json as _j
    rule_names = [name for name, _ in IndiaFraudRuleEngine.RULES]
    for i, name in enumerate(rule_names):
        rid = f"rule_{i:03d}"
        _rules_store[rid] = {
            "id":               rid,
            "name":             name,
            "description":      _RULE_DESCRIPTIONS.get(name, name.replace("_", " ").title()),
            "condition":        _RULE_CONDITIONS.get(name, ""),
            "action":           _RULE_ACTIONS.get(name, "review"),
            "priority":         i + 1,
            "enabled":          True,
            "triggered_count":  0,
            "last_triggered":   None,
        }

_init_rules_store()

# Alias 10 — /api/rules
@app.get("/api/rules")
def api_rules(user: dict = Depends(get_current_user)):
    return list(_rules_store.values())

@app.put("/api/rules/{rule_id}")
@app.post("/api/rules/{rule_id}")
def api_update_rule(rule_id: str, patch: dict = Body(...), user: dict = Depends(require_admin)):
    if rule_id not in _rules_store:
        raise HTTPException(status_code=404, detail="Rule not found")
    _rules_store[rule_id].update({k: v for k, v in patch.items() if k != "id"})
    return _rules_store[rule_id]

@app.patch("/api/rules/{rule_id}")
def api_patch_rule(rule_id: str, patch: dict = Body(...), user: dict = Depends(require_admin)):
    if rule_id not in _rules_store:
        raise HTTPException(status_code=404, detail="Rule not found")
    _rules_store[rule_id].update({k: v for k, v in patch.items() if k != "id"})
    return _rules_store[rule_id]

@app.post("/api/rules/{rule_id}/delete")
def api_delete_rule(rule_id: str, user: dict = Depends(require_admin)):
    if rule_id not in _rules_store:
        raise HTTPException(status_code=404, detail="Rule not found")
    del _rules_store[rule_id]
    return {"ok": True, "deleted": rule_id}

# Alias 11 — /api/cards
@app.get("/api/cards")
def api_cards(user: dict = Depends(get_current_user)):
    conn   = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT
            COALESCE(NULLIF(t.payment_method, ''), t.card_type, 'UNKNOWN') as type,
            COUNT(*) as transactions,
            SUM(CASE WHEN fa.action = 'BLOCK' THEN 1 ELSE 0 END) as fraud
        FROM transactions t
        LEFT JOIN fraud_analysis fa ON t.id = fa.transaction_id
        GROUP BY COALESCE(NULLIF(t.payment_method, ''), t.card_type, 'UNKNOWN')
        ORDER BY transactions DESC
    """)
    rows = cursor.fetchall()
    conn.close()
    return [dict(row) for row in rows]

# Alias 12 — /api/rules/top
@app.get("/api/rules/top")
def api_top_rules(user: dict = Depends(get_current_user)):
    import json as j
    patterns    = get_fraud_patterns()
    rule_combos = patterns.get("rule_combinations", [])
    rule_counts: dict = {}
    for combo in rule_combos:
        try:
            rules = j.loads(combo["rules_fired"]) if isinstance(combo["rules_fired"], str) else combo["rules_fired"]
            for rule in rules:
                rule_counts[rule] = rule_counts.get(rule, 0) + combo.get("count", 1)
        except:
            pass
    return [
        {"rule": rule, "count": count}
        for rule, count in sorted(rule_counts.items(), key=lambda x: x[1], reverse=True)[:10]
    ]

# Alias 13 — /api/users/{user_id}
@app.get("/api/users/{user_id}")
def api_user_detail(user_id: str, user: dict = Depends(get_current_user)):
    txns = get_user_transactions(user_id, limit=20)
    return {
        "user_id":      user_id,
        "transactions": txns,
    }
