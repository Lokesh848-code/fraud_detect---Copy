"""
Database module for Fraud Detection System
Stores transactions, fraud analysis results, and user history in SQLite
"""
import sqlite3
import json
from datetime import datetime, timedelta
from typing import Optional, List, Dict, Any
import os
import logging
import time
from dotenv import load_dotenv

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(BACKEND_DIR)
load_dotenv(os.path.join(BACKEND_DIR, ".env"))

DB_MODE = os.getenv("DB_MODE", "sqlite")
DB_PATH = os.getenv("DB_PATH", os.path.join(PROJECT_ROOT, "fraud_detection.db"))
if not os.path.isabs(DB_PATH):
    DB_PATH = os.path.abspath(os.path.join(BACKEND_DIR, DB_PATH))
DB_TIMEOUT_SECONDS = float(os.getenv("DB_TIMEOUT_SECONDS", "30"))
DB_RETRY_ATTEMPTS = int(os.getenv("DB_RETRY_ATTEMPTS", "3"))
DB_RETRY_DELAY_SECONDS = float(os.getenv("DB_RETRY_DELAY_SECONDS", "0.08"))

LOG_DIR = os.path.join(PROJECT_ROOT, "logs")
os.makedirs(LOG_DIR, exist_ok=True)
logger = logging.getLogger("fraud.database")
if not logger.handlers:
    handler = logging.FileHandler(os.path.join(LOG_DIR, "backend.log"), encoding="utf-8")
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s %(message)s"))
    logger.addHandler(handler)
logger.setLevel(logging.INFO)

PG_CONFIG = {
    "dbname":   os.getenv("DB_NAME", "fraud_db"),
    "user":     os.getenv("DB_USER", "fraud_user"),
    "password": os.getenv("DB_PASSWORD", "fraud123"),
    "host":     os.getenv("DB_HOST", "localhost"),
    "port":     os.getenv("DB_PORT", "5432"),
}

def get_connection():
    """Get database connection — SQLite or PostgreSQL based on DB_MODE"""
    if DB_MODE == "postgres":
        import psycopg2
        conn = psycopg2.connect(**PG_CONFIG)
        return conn
    else:
        conn = sqlite3.connect(DB_PATH, timeout=DB_TIMEOUT_SECONDS)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA busy_timeout = 30000")
        conn.execute("PRAGMA journal_mode = WAL")
        conn.execute("PRAGMA synchronous = NORMAL")
        conn.execute("PRAGMA foreign_keys = ON")
        return conn


def _run_with_retry(operation_name: str, fn):
    last_error = None
    for attempt in range(1, DB_RETRY_ATTEMPTS + 1):
        try:
            return fn()
        except sqlite3.OperationalError as exc:
            last_error = exc
            message = str(exc).lower()
            if "locked" not in message and "busy" not in message:
                logger.exception("%s failed", operation_name)
                raise
            logger.warning(
                "%s database busy attempt=%s/%s error=%s",
                operation_name, attempt, DB_RETRY_ATTEMPTS, exc,
            )
            time.sleep(DB_RETRY_DELAY_SECONDS * attempt)
        except Exception:
            logger.exception("%s failed", operation_name)
            raise
    logger.error("%s exhausted retries error=%s", operation_name, last_error)
    raise last_error

def init_db():
    """Initialize database tables"""
    conn = get_connection()
    cursor = conn.cursor()

    # Transactions table - stores all analyzed transactions
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id TEXT NOT NULL,
            card_id TEXT NOT NULL,
            transaction_amt_inr REAL NOT NULL,
            hour_ist INTEGER,
            spike_ratio REAL DEFAULT 1.0,
            card_type TEXT DEFAULT 'visa',
            card_category TEXT DEFAULT 'debit',
            city TEXT,
            sender_name TEXT,
            sender_handle TEXT,
            receiver_name TEXT,
            payment_method TEXT DEFAULT 'UPI',
            scenario_type TEXT,
            scenario_label TEXT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    # Add missing columns to existing tables (migration for older databases)
    try:
        cursor.execute('ALTER TABLE transactions ADD COLUMN card_type TEXT DEFAULT "visa"')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE transactions ADD COLUMN card_category TEXT DEFAULT "debit"')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE transactions ADD COLUMN city TEXT')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE transactions ADD COLUMN sender_name TEXT')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE transactions ADD COLUMN sender_handle TEXT')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE transactions ADD COLUMN receiver_name TEXT')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE transactions ADD COLUMN payment_method TEXT DEFAULT "UPI"')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE transactions ADD COLUMN scenario_type TEXT')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE transactions ADD COLUMN scenario_label TEXT')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE transactions ADD COLUMN timestamp DATETIME')
    except sqlite3.OperationalError:
        pass  # Column already exists

    # Fraud analysis results table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS fraud_analysis (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            transaction_id INTEGER NOT NULL,
            risk_score REAL NOT NULL,
            action TEXT NOT NULL,
            ml_score REAL,
            graph_score REAL,
            rule_score REAL,
            rules_fired TEXT,
            explanation TEXT,
            analyzed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (transaction_id) REFERENCES transactions(id)
        )
    ''')

    # User history table - tracks user behavior patterns
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS user_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id TEXT NOT NULL,
            card_id TEXT NOT NULL,
            avg_30d REAL DEFAULT 3500.0,
            txn_last_1hr INTEGER DEFAULT 0,
            usual_city TEXT,
            total_transactions INTEGER DEFAULT 0,
            fraud_count INTEGER DEFAULT 0,
            risk_score_avg REAL DEFAULT 0,
            last_transaction DATETIME,
            last_updated DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user_id, card_id)
        )
    ''')

    # Add missing columns to existing user_history tables
    try:
        cursor.execute('ALTER TABLE user_history ADD COLUMN avg_30d REAL DEFAULT 3500.0')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE user_history ADD COLUMN txn_last_1hr INTEGER DEFAULT 0')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE user_history ADD COLUMN usual_city TEXT')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE user_history ADD COLUMN total_transactions INTEGER DEFAULT 0')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE user_history ADD COLUMN fraud_count INTEGER DEFAULT 0')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE user_history ADD COLUMN risk_score_avg REAL DEFAULT 0')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE user_history ADD COLUMN last_transaction DATETIME')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE user_history ADD COLUMN last_updated DATETIME DEFAULT CURRENT_TIMESTAMP')
    except sqlite3.OperationalError:
        pass  # Column already exists

    # Alert log table - stores blocked/hold transactions for review
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS alert_log (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            transaction_id INTEGER NOT NULL,
            alert_type TEXT NOT NULL,
            severity TEXT,
            reviewed INTEGER DEFAULT 0,
            reviewed_by TEXT,
            review_notes TEXT,
            resolved_at DATETIME,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (transaction_id) REFERENCES transactions(id)
        )
    ''')

    # Add missing columns to existing alert_log tables
    try:
        cursor.execute('ALTER TABLE alert_log ADD COLUMN severity TEXT')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE alert_log ADD COLUMN reviewed INTEGER DEFAULT 0')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE alert_log ADD COLUMN reviewed_by TEXT')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE alert_log ADD COLUMN review_notes TEXT')
    except sqlite3.OperationalError:
        pass  # Column already exists
    try:
        cursor.execute('ALTER TABLE alert_log ADD COLUMN resolved_at DATETIME')
    except sqlite3.OperationalError:
        pass  # Column already exists

    # Analyst actions table - stores manual review decisions for transactions
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS analyst_actions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            transaction_id INTEGER NOT NULL,
            action TEXT NOT NULL,
            reviewer TEXT NOT NULL,
            notes TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (transaction_id) REFERENCES transactions(id)
        )
    ''')

    # Retrain logs table - stores admin-triggered model retrain outcomes
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS retrain_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            status TEXT NOT NULL,
            message TEXT,
            triggered_by TEXT,
            started_at DATETIME,
            completed_at DATETIME,
            details TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    # Hourly stats for charts
    cursor.execute('''
        CREATE VIEW IF NOT EXISTS hourly_stats AS
        SELECT
            strftime('%H', timestamp) as hour,
            COUNT(*) as transaction_count,
            SUM(CASE WHEN fa.action = 'BLOCK' THEN 1 ELSE 0 END) as blocked_count,
            SUM(CASE WHEN fa.action = 'HOLD_FOR_CONFIRMATION' THEN 1 ELSE 0 END) as hold_count,
            SUM(CASE WHEN fa.action = 'ALLOW' THEN 1 ELSE 0 END) as allowed_count,
            AVG(fa.risk_score) as avg_risk
        FROM transactions t
        LEFT JOIN fraud_analysis fa ON t.id = fa.transaction_id
        GROUP BY strftime('%H', timestamp)
        ORDER BY hour
    ''')

    # Daily stats for charts
    cursor.execute('''
        CREATE VIEW IF NOT EXISTS daily_stats AS
        SELECT
            date(timestamp) as date,
            COUNT(*) as transaction_count,
            SUM(CASE WHEN fa.action = 'BLOCK' THEN 1 ELSE 0 END) as blocked_count,
            SUM(transaction_amt_inr) as total_amount,
            AVG(fa.risk_score) as avg_risk
        FROM transactions t
        LEFT JOIN fraud_analysis fa ON t.id = fa.transaction_id
        GROUP BY date(timestamp)
        ORDER BY date DESC
        LIMIT 7
    ''')

    # Dashboard stats view
    cursor.execute('''
        CREATE VIEW IF NOT EXISTS dashboard_stats AS
        SELECT
            COUNT(DISTINCT t.id) as total_transactions,
            COUNT(DISTINCT CASE WHEN fa.action = 'BLOCK' THEN t.id END) as blocked_count,
            COUNT(DISTINCT CASE WHEN fa.action = 'HOLD_FOR_CONFIRMATION' THEN t.id END) as hold_count,
            COUNT(DISTINCT CASE WHEN fa.action = 'ALLOW' THEN t.id END) as allowed_count,
            ROUND(AVG(fa.risk_score), 3) as avg_risk_score,
            ROUND(SUM(t.transaction_amt_inr), 2) as total_amount,
            ROUND(SUM(CASE WHEN fa.action = 'BLOCK' THEN t.transaction_amt_inr ELSE 0 END), 2) as blocked_amount,
            ROUND((COUNT(DISTINCT CASE WHEN fa.action = 'BLOCK' THEN t.id END) * 100.0 /
                   NULLIF(COUNT(DISTINCT t.id), 0)), 2) as fraud_rate
        FROM transactions t
        LEFT JOIN fraud_analysis fa ON t.id = fa.transaction_id
    ''')

    # High risk transactions view
    cursor.execute('''
        CREATE VIEW IF NOT EXISTS high_risk_transactions AS
        SELECT t.*, fa.risk_score, fa.action, fa.ml_score, fa.rules_fired
        FROM transactions t
        JOIN fraud_analysis fa ON t.id = fa.transaction_id
        WHERE fa.risk_score >= 0.5
        ORDER BY fa.risk_score DESC, t.timestamp DESC
    ''')

    conn.commit()
    conn.close()
    logger.info("database_initialized path=%s", DB_PATH)

def log_transaction(user_id: str, card_id: str, amount: float, hour_ist: int,
                    spike_ratio: float = 1.0, card_type: str = "visa",
                    card_category: str = "debit", city: str = "",
                    sender_name: str = "", sender_handle: str = "",
                    receiver_name: str = "", payment_method: str = "UPI",
                    scenario_type: str = "", scenario_label: str = "",
                    timestamp: Optional[str] = None) -> int:
    """Log a new transaction and return its ID"""
    logger.info(
        "transaction_insert_start user_id=%s card_id=%s amount=%.2f scenario=%s",
        user_id, card_id, float(amount), scenario_type,
    )

    def _insert():
        conn = get_connection()
        try:
            cursor = conn.cursor()
            if timestamp:
                cursor.execute('''
                    INSERT INTO transactions (user_id, card_id, transaction_amt_inr, hour_ist,
                                              spike_ratio, card_type, card_category, city,
                                              sender_name, sender_handle, receiver_name,
                                              payment_method, scenario_type, scenario_label,
                                              timestamp)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ''', (
                    user_id, card_id, amount, hour_ist, spike_ratio, card_type, card_category, city,
                    sender_name, sender_handle, receiver_name, payment_method, scenario_type,
                    scenario_label, timestamp
                ))
            else:
                cursor.execute('''
                    INSERT INTO transactions (user_id, card_id, transaction_amt_inr, hour_ist,
                                              spike_ratio, card_type, card_category, city,
                                              sender_name, sender_handle, receiver_name,
                                              payment_method, scenario_type, scenario_label)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ''', (
                    user_id, card_id, amount, hour_ist, spike_ratio, card_type, card_category, city,
                    sender_name, sender_handle, receiver_name, payment_method, scenario_type,
                    scenario_label
                ))
            conn.commit()
            txn_id = cursor.lastrowid
            logger.info(
                "transaction_stored txn_id=%s user_id=%s card_id=%s amount=%.2f scenario=%s",
                txn_id, user_id, card_id, float(amount), scenario_type,
            )
            return txn_id
        except Exception:
            conn.rollback()
            logger.exception(
                "transaction_insert_failed user_id=%s card_id=%s amount=%s scenario=%s",
                user_id, card_id, amount, scenario_type,
            )
            raise
        finally:
            conn.close()

    return _run_with_retry("log_transaction", _insert)


def validate_transaction_storage(sample: Optional[Dict[str, Any]] = None,
                                 cleanup: bool = True) -> Dict[str, Any]:
    """Insert, fetch, compare, and confirm transaction field integrity."""
    sample = sample or {
        "user_id": "DB_VALIDATION_USER",
        "card_id": "DB_VALIDATION_CARD",
        "amount": 12345.67,
        "spike_ratio": 2.5,
        "hour_ist": 14,
        "city": "Mumbai",
        "payment_method": "UPI",
        "sender_name": "Validation Sender",
        "sender_handle": "validation@upi",
        "receiver_name": "Validation Receiver",
        "scenario_type": "storage_validation",
        "scenario_label": "Storage Validation",
        "timestamp": datetime.utcnow().isoformat(),
        "card_type": "visa",
        "card_category": "debit",
    }

    txn_id = log_transaction(
        user_id=sample["user_id"],
        card_id=sample["card_id"],
        amount=sample["amount"],
        hour_ist=sample["hour_ist"],
        spike_ratio=sample["spike_ratio"],
        card_type=sample.get("card_type", "visa"),
        card_category=sample.get("card_category", "debit"),
        city=sample["city"],
        sender_name=sample["sender_name"],
        sender_handle=sample["sender_handle"],
        receiver_name=sample["receiver_name"],
        payment_method=sample["payment_method"],
        scenario_type=sample["scenario_type"],
        scenario_label=sample.get("scenario_label", ""),
        timestamp=sample["timestamp"],
    )

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM transactions WHERE id = ?", (txn_id,))
    row = cursor.fetchone()

    expected = {
        "user_id": sample["user_id"],
        "card_id": sample["card_id"],
        "transaction_amt_inr": float(sample["amount"]),
        "spike_ratio": float(sample["spike_ratio"]),
        "hour_ist": int(sample["hour_ist"]),
        "city": sample["city"],
        "payment_method": sample["payment_method"],
        "sender_name": sample["sender_name"],
        "sender_handle": sample["sender_handle"],
        "receiver_name": sample["receiver_name"],
        "scenario_type": sample["scenario_type"],
        "timestamp": sample["timestamp"],
    }

    fetched = dict(row) if row else {}
    mismatches = {}
    for key, expected_value in expected.items():
        actual_value = fetched.get(key)
        if isinstance(expected_value, float):
            matches = abs(float(actual_value or 0) - expected_value) < 0.001
        elif isinstance(expected_value, int):
            matches = int(actual_value or 0) == expected_value
        else:
            matches = str(actual_value) == str(expected_value)
        if not matches:
            mismatches[key] = {"expected": expected_value, "actual": actual_value}

    if cleanup:
        cursor.execute("DELETE FROM transactions WHERE id = ?", (txn_id,))
        conn.commit()
    conn.close()

    return {
        "ok": row is not None and not mismatches,
        "transaction_id": txn_id,
        "mismatches": mismatches,
        "checked_fields": list(expected.keys()),
    }

def log_fraud_analysis(txn_id: int, risk_score: float, action: str,
                       ml_score: float, graph_score: float, rule_score: float,
                       rules_fired: List[str], explanation: str):
    """Log fraud analysis result"""
    def _insert():
        conn = get_connection()
        try:
            cursor = conn.cursor()
            cursor.execute('''
                INSERT INTO fraud_analysis
                (transaction_id, risk_score, action, ml_score, graph_score, rule_score, rules_fired, explanation)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ''', (txn_id, risk_score, action, ml_score, graph_score, rule_score,
                  json.dumps(rules_fired), explanation))
            conn.commit()
            logger.info("fraud_analysis_stored txn_id=%s action=%s risk=%.3f", txn_id, action, risk_score)
        except Exception:
            conn.rollback()
            logger.exception("fraud_analysis_insert_failed txn_id=%s", txn_id)
            raise
        finally:
            conn.close()

    return _run_with_retry("log_fraud_analysis", _insert)

def log_alert(txn_id: int, alert_type: str, severity: str = "MEDIUM"):
    """Log an alert for blocked/held transactions"""
    def _insert():
        conn = get_connection()
        try:
            cursor = conn.cursor()
            cursor.execute('''
                INSERT INTO alert_log (transaction_id, alert_type, severity)
                VALUES (?, ?, ?)
            ''', (txn_id, alert_type, severity))
            conn.commit()
            logger.info("alert_stored txn_id=%s alert_type=%s severity=%s", txn_id, alert_type, severity)
        except Exception:
            conn.rollback()
            logger.exception("alert_insert_failed txn_id=%s", txn_id)
            raise
        finally:
            conn.close()

    return _run_with_retry("log_alert", _insert)

def log_analyst_action(txn_id: int, action: str, reviewer: str, notes: str = "") -> int:
    """Log a manual analyst action for a transaction"""
    def _insert():
        conn = get_connection()
        try:
            cursor = conn.cursor()
            cursor.execute('''
                INSERT INTO analyst_actions (transaction_id, action, reviewer, notes)
                VALUES (?, ?, ?, ?)
            ''', (txn_id, action, reviewer, notes))
            conn.commit()
            action_id = cursor.lastrowid
            logger.info("analyst_action_stored txn_id=%s action=%s reviewer=%s", txn_id, action, reviewer)
            return action_id
        except Exception:
            conn.rollback()
            logger.exception("analyst_action_insert_failed txn_id=%s", txn_id)
            raise
        finally:
            conn.close()

    return _run_with_retry("log_analyst_action", _insert)

def review_alert_by_transaction(txn_id: int, reviewed_by: str, notes: str = "") -> int:
    """Mark any open alerts for a transaction as reviewed"""
    def _update():
        conn = get_connection()
        try:
            cursor = conn.cursor()
            cursor.execute('''
                UPDATE alert_log
                SET reviewed = 1, reviewed_by = ?, review_notes = ?, resolved_at = CURRENT_TIMESTAMP
                WHERE transaction_id = ? AND reviewed = 0
            ''', (reviewed_by, notes, txn_id))
            affected_rows = cursor.rowcount
            conn.commit()
            logger.info("alerts_reviewed_by_txn txn_id=%s reviewed=%s", txn_id, affected_rows)
            return affected_rows
        except Exception:
            conn.rollback()
            logger.exception("alert_review_by_txn_failed txn_id=%s", txn_id)
            raise
        finally:
            conn.close()

    return _run_with_retry("review_alert_by_transaction", _update)

def get_recent_count_for_user(cursor, user_id: str, card_id: str, hours: int = 1) -> int:
    """Get the number of transactions for a user/card within the last N hours"""
    cursor.execute('''
        SELECT COUNT(*) AS txn_count
        FROM transactions
        WHERE user_id = ? AND card_id = ?
          AND timestamp >= datetime('now', ?)
    ''', (user_id, card_id, f'-{hours} hour'))
    row = cursor.fetchone()
    return int(row["txn_count"]) if row else 0

def update_user_history(user_id: str, card_id: str, avg_30d: float,
                        city: str = "", is_fraud: bool = False, risk_score: float = 0):
    """Update or create user history"""
    def _upsert():
        conn = get_connection()
        try:
            cursor = conn.cursor()
            recent_txn_count = get_recent_count_for_user(cursor, user_id, card_id, hours=1)
            city_value = city or None

            cursor.execute('''
                SELECT total_transactions, fraud_count FROM user_history
                WHERE user_id = ? AND card_id = ?
            ''', (user_id, card_id))
            row = cursor.fetchone()

            if row:
                cursor.execute('''
                    UPDATE user_history
                    SET avg_30d = ?, txn_last_1hr = ?,
                        usual_city = COALESCE(NULLIF(?, ''), usual_city),
                        total_transactions = total_transactions + 1,
                        fraud_count = fraud_count + ?,
                        risk_score_avg = (risk_score_avg * total_transactions + ?) / (total_transactions + 1),
                        last_transaction = CURRENT_TIMESTAMP,
                        last_updated = CURRENT_TIMESTAMP
                    WHERE user_id = ? AND card_id = ?
                ''', (
                    avg_30d, recent_txn_count, city or "", 1 if is_fraud else 0,
                    risk_score, user_id, card_id
                ))
            else:
                cursor.execute('''
                    INSERT INTO user_history
                    (user_id, card_id, avg_30d, txn_last_1hr, usual_city,
                     total_transactions, fraud_count, risk_score_avg, last_transaction)
                    VALUES (?, ?, ?, ?, ?, 1, ?, ?, CURRENT_TIMESTAMP)
                ''', (
                    user_id, card_id, avg_30d, recent_txn_count, city_value,
                    1 if is_fraud else 0, risk_score
                ))

            conn.commit()
            logger.info("user_history_updated user_id=%s card_id=%s risk=%.3f", user_id, card_id, risk_score)
        except Exception:
            conn.rollback()
            logger.exception("user_history_update_failed user_id=%s card_id=%s", user_id, card_id)
            raise
        finally:
            conn.close()

    return _run_with_retry("update_user_history", _upsert)

def get_user_history(user_id: str, card_id: str) -> Optional[Dict]:
    """Get user history for fraud analysis"""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT avg_30d, txn_last_1hr, usual_city, total_transactions, fraud_count, risk_score_avg
        FROM user_history WHERE user_id = ? AND card_id = ?
    ''', (user_id, card_id))
    row = cursor.fetchone()
    conn.close()

    if row:
        return dict(row)
    return None

def get_recent_transactions(limit: int = 50) -> List[Dict]:
    """Get recent transactions with analysis results"""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT t.*, fa.risk_score, fa.action, fa.ml_score, fa.graph_score,
               fa.rule_score, fa.rules_fired, fa.explanation, fa.analyzed_at,
               al.id AS alert_id, al.reviewed AS alert_reviewed, al.alert_type,
               aa.action AS analyst_action, aa.reviewer AS analyst_reviewer,
               aa.notes AS analyst_notes, aa.created_at AS analyst_action_at
        FROM transactions t
        LEFT JOIN fraud_analysis fa ON t.id = fa.transaction_id
        LEFT JOIN alert_log al ON t.id = al.transaction_id
        LEFT JOIN (
            SELECT aa1.transaction_id, aa1.action, aa1.reviewer, aa1.notes, aa1.created_at
            FROM analyst_actions aa1
            INNER JOIN (
                SELECT transaction_id, MAX(id) AS max_id
                FROM analyst_actions
                GROUP BY transaction_id
            ) latest
            ON aa1.id = latest.max_id
        ) aa ON t.id = aa.transaction_id
        ORDER BY t.id DESC
        LIMIT ?
    ''', (limit,))
    rows = cursor.fetchall()
    conn.close()

    results = []
    for row in rows:
        d = dict(row)
        if d.get('rules_fired'):
            try:
                d['rules_fired'] = json.loads(d['rules_fired'])
            except:
                d['rules_fired'] = []
        results.append(d)
    return results

def get_dashboard_stats() -> Dict:
    """Get dashboard statistics"""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute('SELECT * FROM dashboard_stats')
    row = cursor.fetchone()
    conn.close()

    if row:
        return dict(row)
    return {
        'total_transactions': 0, 'blocked_count': 0, 'hold_count': 0,
        'allowed_count': 0, 'avg_risk_score': 0, 'total_amount': 0,
        'blocked_amount': 0, 'fraud_rate': 0
    }

def get_hourly_stats() -> List[Dict]:
    """Get hourly transaction statistics"""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute('SELECT * FROM hourly_stats')
    rows = cursor.fetchall()
    conn.close()
    return [dict(row) for row in rows]

def get_daily_stats() -> List[Dict]:
    """Get daily transaction statistics for the last 7 days"""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute('SELECT * FROM daily_stats')
    rows = cursor.fetchall()
    conn.close()
    return [dict(row) for row in rows]

def get_high_risk_transactions(limit: int = 20) -> List[Dict]:
    """Get high risk transactions"""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT * FROM high_risk_transactions
        ORDER BY id DESC
        LIMIT ?
    ''', (limit,))
    rows = cursor.fetchall()
    conn.close()

    results = []
    for row in rows:
        d = dict(row)
        if d.get('rules_fired'):
            try:
                d['rules_fired'] = json.loads(d['rules_fired'])
            except:
                d['rules_fired'] = []
        results.append(d)
    return results

def get_alerts(unreviewed_only: bool = False) -> List[Dict]:
    """Get alerts for review"""
    conn = get_connection()
    cursor = conn.cursor()

    if unreviewed_only:
        cursor.execute('''
            SELECT al.*, t.user_id, t.card_id, t.transaction_amt_inr,
                   t.card_type, t.card_category, fa.action, fa.risk_score
            FROM alert_log al
            JOIN transactions t ON al.transaction_id = t.id
            JOIN fraud_analysis fa ON t.id = fa.transaction_id
            WHERE al.reviewed = 0
            ORDER BY al.created_at DESC
        ''')
    else:
        cursor.execute('''
            SELECT al.*, t.user_id, t.card_id, t.transaction_amt_inr,
                   t.card_type, t.card_category, fa.action, fa.risk_score
            FROM alert_log al
            JOIN transactions t ON al.transaction_id = t.id
            JOIN fraud_analysis fa ON t.id = fa.transaction_id
            ORDER BY al.created_at DESC
            LIMIT 100
        ''')

    rows = cursor.fetchall()
    conn.close()
    return [dict(row) for row in rows]

def review_alert(alert_id: int, reviewed_by: str, notes: str = ""):
    """Mark an alert as reviewed"""
    def _update():
        conn = get_connection()
        try:
            cursor = conn.cursor()
            cursor.execute('''
                UPDATE alert_log
                SET reviewed = 1, reviewed_by = ?, review_notes = ?, resolved_at = CURRENT_TIMESTAMP
                WHERE id = ?
            ''', (reviewed_by, notes, alert_id))
            affected_rows = cursor.rowcount
            conn.commit()
            logger.info(
                "alert_reviewed alert_id=%s reviewed_by=%s affected_rows=%s",
                alert_id, reviewed_by, affected_rows,
            )
            return affected_rows
        except Exception:
            conn.rollback()
            logger.exception("alert_review_failed alert_id=%s", alert_id)
            raise
        finally:
            conn.close()

    return _run_with_retry("review_alert", _update)


def log_retrain_event(status: str, message: str = "", triggered_by: str = "",
                      started_at: Optional[str] = None, completed_at: Optional[str] = None,
                      details: Optional[Dict[str, Any]] = None) -> int:
    """Store a retrain status event for admin audit/debugging."""
    def _insert():
        conn = get_connection()
        try:
            cursor = conn.cursor()
            cursor.execute('''
                INSERT INTO retrain_logs
                    (status, message, triggered_by, started_at, completed_at, details)
                VALUES (?, ?, ?, ?, ?, ?)
            ''', (
                status,
                message,
                triggered_by,
                started_at,
                completed_at,
                json.dumps(details or {}, default=str),
            ))
            log_id = cursor.lastrowid
            conn.commit()
            logger.info("retrain_event_stored id=%s status=%s triggered_by=%s", log_id, status, triggered_by)
            return log_id
        except Exception:
            conn.rollback()
            logger.exception("retrain_event_store_failed status=%s", status)
            raise
        finally:
            conn.close()

    return _run_with_retry("log_retrain_event", _insert)


def get_retrain_logs(limit: int = 20) -> List[Dict]:
    """Return recent retrain audit events."""
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute('''
            SELECT *
            FROM retrain_logs
            ORDER BY created_at DESC, id DESC
            LIMIT ?
        ''', (limit,))
        rows = cursor.fetchall()
        results = []
        for row in rows:
            item = dict(row)
            try:
                item["details"] = json.loads(item.get("details") or "{}")
            except json.JSONDecodeError:
                item["details"] = {}
            results.append(item)
        return results
    finally:
        conn.close()

def get_transaction_by_id(txn_id: int) -> Optional[Dict]:
    """Get a specific transaction with its analysis"""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT t.*, fa.risk_score, fa.action, fa.ml_score, fa.graph_score,
               fa.rule_score, fa.rules_fired, fa.explanation,
               al.id AS alert_id, al.reviewed AS alert_reviewed, al.alert_type,
               aa.action AS analyst_action, aa.reviewer AS analyst_reviewer,
               aa.notes AS analyst_notes, aa.created_at AS analyst_action_at
        FROM transactions t
        LEFT JOIN fraud_analysis fa ON t.id = fa.transaction_id
        LEFT JOIN alert_log al ON t.id = al.transaction_id
        LEFT JOIN (
            SELECT aa1.transaction_id, aa1.action, aa1.reviewer, aa1.notes, aa1.created_at
            FROM analyst_actions aa1
            INNER JOIN (
                SELECT transaction_id, MAX(id) AS max_id
                FROM analyst_actions
                GROUP BY transaction_id
            ) latest
            ON aa1.id = latest.max_id
        ) aa ON t.id = aa.transaction_id
        WHERE t.id = ?
    ''', (txn_id,))
    row = cursor.fetchone()
    conn.close()

    if row:
        d = dict(row)
        if d.get('rules_fired'):
            try:
                d['rules_fired'] = json.loads(d['rules_fired'])
            except:
                d['rules_fired'] = []
        return d
    return None

def get_user_transactions(user_id: str, limit: int = 20) -> List[Dict]:
    """Get all transactions for a specific user"""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute('''
        SELECT t.*, fa.risk_score, fa.action, fa.ml_score,
               fa.graph_score, fa.rule_score, fa.rules_fired, fa.explanation
        FROM transactions t
        LEFT JOIN fraud_analysis fa ON t.id = fa.transaction_id
        WHERE t.user_id = ?
        ORDER BY t.id DESC
        LIMIT ?
    ''', (user_id, limit))
    rows = cursor.fetchall()
    conn.close()

    results = []
    for row in rows:
        d = dict(row)
        if d.get('rules_fired'):
            try:
                d['rules_fired'] = json.loads(d['rules_fired'])
            except:
                d['rules_fired'] = []
        results.append(d)
    return results

def get_fraud_patterns() -> Dict:
    """Analyze fraud patterns from historical data"""
    conn = get_connection()
    cursor = conn.cursor()

    patterns = {}

    # Fraud by hour
    cursor.execute('''
        SELECT t.hour_ist, COUNT(*) as count, AVG(fa.risk_score) as avg_risk
        FROM transactions t
        JOIN fraud_analysis fa ON t.id = fa.transaction_id
        WHERE fa.action IN ('BLOCK', 'HOLD_FOR_CONFIRMATION')
        GROUP BY t.hour_ist
        ORDER BY count DESC
        LIMIT 5
    ''')
    patterns['by_hour'] = [dict(row) for row in cursor.fetchall()]

    # Fraud by card type
    cursor.execute('''
        SELECT t.card_type, COUNT(*) as count,
               SUM(CASE WHEN fa.action = 'BLOCK' THEN 1 ELSE 0 END) as blocked
        FROM transactions t
        LEFT JOIN fraud_analysis fa ON t.id = fa.transaction_id
        GROUP BY t.card_type
    ''')
    patterns['by_card_type'] = [dict(row) for row in cursor.fetchall()]

    # Common rules fired
    cursor.execute('''
        SELECT fa.rules_fired, COUNT(*) as count
        FROM fraud_analysis fa
        WHERE fa.rules_fired IS NOT NULL AND fa.rules_fired != '[]'
        GROUP BY fa.rules_fired
        ORDER BY count DESC
        LIMIT 10
    ''')
    patterns['rule_combinations'] = [dict(row) for row in cursor.fetchall()]

    conn.close()
    return patterns

# Initialize database when module is imported
init_db()
