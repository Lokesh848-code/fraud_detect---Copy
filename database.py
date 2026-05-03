"""
Database module for Fraud Detection System
Stores transactions, fraud analysis results, and user history in SQLite
"""
import sqlite3
import json
from datetime import datetime, timedelta
from typing import Optional, List, Dict
import os
from dotenv import load_dotenv

load_dotenv()

DB_MODE = os.getenv("DB_MODE", "sqlite")
DB_PATH = os.getenv("DB_PATH", "fraud_detection.db")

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
        conn = sqlite3.connect(DB_PATH)
        conn.row_factory = sqlite3.Row
        return conn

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
    print(f"Database initialized at {DB_PATH}")

def get_connection():
    """Get database connection with row factory"""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def log_transaction(user_id: str, card_id: str, amount: float, hour_ist: int,
                    spike_ratio: float = 1.0, card_type: str = "visa",
                    card_category: str = "debit", city: str = "",
                    sender_name: str = "", sender_handle: str = "",
                    receiver_name: str = "", payment_method: str = "UPI",
                    scenario_type: str = "", scenario_label: str = "") -> int:
    """Log a new transaction and return its ID"""
    conn = get_connection()
    cursor = conn.cursor()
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
    conn.close()
    return txn_id

def log_fraud_analysis(txn_id: int, risk_score: float, action: str,
                       ml_score: float, graph_score: float, rule_score: float,
                       rules_fired: List[str], explanation: str):
    """Log fraud analysis result"""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute('''
        INSERT INTO fraud_analysis
        (transaction_id, risk_score, action, ml_score, graph_score, rule_score, rules_fired, explanation)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ''', (txn_id, risk_score, action, ml_score, graph_score, rule_score,
          json.dumps(rules_fired), explanation))
    conn.commit()
    conn.close()

def log_alert(txn_id: int, alert_type: str, severity: str = "MEDIUM"):
    """Log an alert for blocked/held transactions"""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute('''
        INSERT INTO alert_log (transaction_id, alert_type, severity)
        VALUES (?, ?, ?)
    ''', (txn_id, alert_type, severity))
    conn.commit()
    conn.close()

def log_analyst_action(txn_id: int, action: str, reviewer: str, notes: str = "") -> int:
    """Log a manual analyst action for a transaction"""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute('''
        INSERT INTO analyst_actions (transaction_id, action, reviewer, notes)
        VALUES (?, ?, ?, ?)
    ''', (txn_id, action, reviewer, notes))
    conn.commit()
    action_id = cursor.lastrowid
    conn.close()
    return action_id

def review_alert_by_transaction(txn_id: int, reviewed_by: str, notes: str = "") -> int:
    """Mark any open alerts for a transaction as reviewed"""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute('''
        UPDATE alert_log
        SET reviewed = 1, reviewed_by = ?, review_notes = ?, resolved_at = CURRENT_TIMESTAMP
        WHERE transaction_id = ? AND reviewed = 0
    ''', (reviewed_by, notes, txn_id))
    affected_rows = cursor.rowcount
    conn.commit()
    conn.close()
    return affected_rows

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
    conn = get_connection()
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
    conn.close()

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
        ORDER BY t.timestamp DESC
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
    cursor.execute('SELECT * FROM high_risk_transactions LIMIT ?', (limit,))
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
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute('''
        UPDATE alert_log
        SET reviewed = 1, reviewed_by = ?, review_notes = ?, resolved_at = CURRENT_TIMESTAMP
        WHERE id = ?
    ''', (reviewed_by, notes, alert_id))
    conn.commit()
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
        ORDER BY t.timestamp DESC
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
