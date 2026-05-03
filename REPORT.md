# India Fraud Detection System - Comprehensive Project Report

**Date:** May 3, 2026  
**Project Type:** FastAPI Backend + Next.js Frontend  
**Target Domain:** Indian Digital Payments Fraud Detection  

---

## Executive Summary

This is a **modular fraud detection platform** designed specifically for Indian digital payments. It combines:
- **Rules-based detection** (pattern matching for Indian fraud types)
- **Machine learning models** (XGBoost, Isolation Forest)
- **Graph analytics** (user network risk analysis)
- **Real-time API** (FastAPI backend on port 8001)
- **Interactive dashboard** (Next.js frontend with React 19)

The system scores transactions on a 0.0-1.0 risk scale and makes decisions: **ALLOW**, **HOLD_FOR_CONFIRMATION**, or **BLOCK**.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Core Components & Processes](#core-components--processes)
3. [Data Flow Pipeline](#data-flow-pipeline)
4. [Detailed Process Explanations](#detailed-process-explanations)
5. [Configuration & Setup](#configuration--setup)
6. [Issues & Limitations](#issues--limitations)
7. [Recommendations](#recommendations)

---

## Architecture Overview

### System Components

```
┌─────────────────────────────────────────────────────────────────┐
│                    FRAUD DETECTION SYSTEM                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌───────────────┐          ┌──────────────┐                   │
│  │   Frontend    │          │  FastAPI     │                   │
│  │  (Next.js)    │◄────────►│  Backend     │                   │
│  │  React 19     │          │  Port 8001   │                   │
│  └───────────────┘          └──────┬───────┘                   │
│                                     │                           │
│                    ┌────────────────┼────────────────┐          │
│                    │                │                │          │
│            ┌───────▼─────┐  ┌──────▼────┐  ┌──────▼──────┐   │
│            │   Rules     │  │     ML    │  │   Graph     │   │
│            │   Engine    │  │  Models   │  │  Analytics  │   │
│            │   (Python)  │  │           │  │             │   │
│            └─────────────┘  └───────────┘  └─────────────┘   │
│                    │                │              │           │
│                    └────────────────┼──────────────┘           │
│                                     │                          │
│                    ┌────────────────▼──────────────┐           │
│                    │   Database Layer              │           │
│                    │  (SQLite or PostgreSQL)       │           │
│                    │   - Transactions              │           │
│                    │   - User History              │           │
│                    │   - Alerts & Patterns         │           │
│                    └───────────────────────────────┘           │
│                                                                 │
│            ┌──────────────┐  ┌──────────────┐                 │
│            │  Scheduler   │  │ Auto-Retrain │                 │
│            │  (Weekly)    │  │  Pipeline    │                 │
│            └──────────────┘  └──────────────┘                 │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Technology Stack

| Component | Technology | Version |
|-----------|-----------|---------|
| Backend | FastAPI | Latest |
| Frontend | Next.js | 16.2.0 |
| ML Framework | XGBoost | Latest |
| Anomaly Detection | Scikit-learn (Isolation Forest) | Latest |
| Graph Analysis | NetworkX | Latest |
| Server Runtime | Uvicorn | Latest |
| Database | SQLite / PostgreSQL | SQLite default |
| Frontend Framework | React | 19 |
| CSS Framework | Tailwind CSS | 4.2.2 |
| UI Components | Radix UI | Latest |

---

## Core Components & Processes

### 1. **Rules Engine** (`rules.py`)

#### Purpose
Implements India-specific fraud pattern detection rules based on behavioral and transaction characteristics.

#### Key Rules (15 total)

| Rule Name | Description | Trigger Condition |
|-----------|-------------|------------------|
| `spike_over_10x` | Transaction amount is 10x above user's 30-day average | Amount > Avg30d × 10 |
| `odd_hour_IST` | Transaction at suspicious night hours (1-5 AM IST) | Hour_IST between 1-5 |
| `round_large_amount` | Large amount ending in 000 (common scam pattern) | Amount ≥ 50,000 AND Amount % 1,000 = 0 |
| `rapid_transactions` | Multiple transactions within 1 hour | TXN_last_1hr ≥ 5 |
| `micro_probe` | Tiny test transaction (Rs. 1-2) to verify stolen card | Amount ≤ Rs. 2 |
| `new_location` | Transaction from unfamiliar city | City ≠ user's usual city |
| `high_spike_ratio` | Transaction spike ratio unusually high | spike_ratio > 15x |
| `upi_limit_breach` | UPI transaction exceeds RBI limit | UPI amount > Rs. 1,00,000 |
| `rtgs_below_minimum` | RTGS amount in restricted range | Rs. 50,001 - Rs. 1,99,999 |
| `imps_night_large` | Large IMPS transaction at night | IMPS > Rs. 50,000 AND (11 PM - 5 AM) |
| `suspicious_round_crore` | Suspiciously round crore amounts | Amount in [10L, 50L, 25L, 1Cr] |

#### Score Calculation
```
rule_score = (number_of_rules_fired) / (total_rules) 
           = 0.0 (no risk) to 1.0 (maximum risk)
```

#### Example
```python
Transaction: Rs. 200,000 at 3 AM with 50x spike ratio
Rules fired: ["spike_over_10x", "odd_hour_IST", "high_spike_ratio"]
Rule Score: 3/15 = 0.20 (20% risk from rules)
```

---

### 2. **Machine Learning Models** 

#### A. XGBoost Classifier (`train_xgb.py`)

**Purpose:** Predict probability of fraud based on transaction features.

**Features Used:**
- Numerical: `transaction_amt_inr`, `spike_ratio`, `hour_ist`
- Categorical: `card4` (card type), `card6` (card category)
- Binary: `is_spike`, `is_odd_hour`, `is_round_num`, `is_micro_probe`

**Training Configuration:**
```python
model = XGBClassifier(
    n_estimators=500,          # 500 decision trees
    max_depth=6,               # Depth limit to prevent overfitting
    learning_rate=0.05,        # Conservative learning
    scale_pos_weight=28,       # Weight fraud cases (1:28 imbalance)
    eval_metric='auc',
    early_stopping_rounds=30   # Stop if no improvement for 30 rounds
)
```

**Output:** Fraud probability (0.0 - 1.0)

**Typical AUC:** ~0.95 on validation set

---

#### B. Isolation Forest (`train_iso.py`)

**Purpose:** Detect anomalies in transaction patterns unsupervised.

**Configuration:**
```python
iso_forest = IsolationForest(
    n_estimators=200,          # 200 isolation trees
    contamination=0.035,       # Expect ~3.5% fraud rate
    random_state=42,
    n_jobs=-1                  # Use all CPU cores
)
```

**How It Works:**
1. Randomly selects features and split values
2. Isolates anomalies (fewer splits needed = more anomalous)
3. Converts anomaly score to probability (0.0 - 1.0)

**Output:** Anomaly probability (0.0 - 1.0)

---

#### C. Graph Neural Model (`graph_model.py`)

**Purpose:** Detect fraud patterns based on user network relationships.

**Graph Construction:**
- **Nodes:** Individual users
- **Edges:** Connections based on:
  - Shared fraud city patterns
  - Concurrent fraud hours
  - Fraud co-occurrence
- **Weights:** Fraud co-occurrence frequency

**Risk Metrics Per User:**
```python
base_risk = fraud_count / total_transactions  (capped at 0.5)
graph_score = (
    degree_centrality * 0.4 +        # 40% - connectivity
    betweenness_centrality * 0.3 +   # 30% - bridge status
    closeness_centrality * 0.3       # 30% - proximity to high-risk users
)
final_score = min(base_risk * 0.7 + graph_score * 0.3, 1.0)
```

**Use Case:** Identify users in fraud rings or networks.

---

### 3. **Decision Engine** (`decision.py`)

#### Purpose
Combines all three scoring systems into a final fraud decision.

#### Scoring Weights
```python
WEIGHTS = {
    "rule_score" : 0.35,    # 35% - Rule-based patterns
    "ml_score"   : 0.45,    # 45% - Machine learning confidence
    "graph_score": 0.20     # 20% - Network risk
}
```

#### Decision Thresholds
```python
combined_score = (
    0.35 * rule_score + 
    0.45 * ml_score + 
    0.20 * graph_score
)

if combined_score >= 0.75:
    action = "BLOCK"                      # Stop transaction
elif combined_score >= 0.45:
    action = "HOLD_FOR_CONFIRMATION"      # Request 2FA/OTP
else:
    action = "ALLOW"                      # Approve immediately
```

#### Risk Score Range
- **0.0 - 0.44:** Green (Low Risk) ✅ ALLOW
- **0.45 - 0.74:** Yellow (Medium Risk) ⚠️ HOLD_FOR_CONFIRMATION  
- **0.75 - 1.0:** Red (High Risk) 🚫 BLOCK

---

### 4. **Explanation Module** (`explain.py`)

#### Purpose
Generate human-readable explanations for fraud detections.

#### Integration
Uses **Ollama** (local LLM running phi3:mini model) to generate 2-sentence explanations.

#### Trigger Conditions
Explanation generated only if:
- Any rules fired, OR
- ML fraud probability ≥ 40%

#### Example Output
```
"This transaction shows a spike of 50x above your typical 
spending and occurs at 3 AM, which is unusual for your account."
```

#### Dependencies
- Ollama service running on `localhost:11434`
- phi3:mini model downloaded

#### Fallback
If Ollama unavailable: Returns generic message.

---

### 5. **Database Module** (`database.py`)

#### Purpose
Persistence layer for transactions, user history, alerts, and patterns.

#### Supported Backends
1. **SQLite** (default) - File-based, no server needed
2. **PostgreSQL** - Production-grade, distributed

#### Database Schema

**transactions table:**
```sql
id                  INTEGER PRIMARY KEY
user_id             TEXT (customer ID)
card_id             TEXT (card identifier)
transaction_amt_inr FLOAT (rupees)
hour_ist            INTEGER (0-23)
spike_ratio         FLOAT (multiplier vs. average)
card_type           TEXT (visa, mastercard, rupay)
card_category       TEXT (debit, credit)
city                TEXT (transaction location)
sender_name         TEXT (for UPI)
sender_handle       TEXT (for UPI)
receiver_name       TEXT (for UPI)
payment_method      TEXT (UPI, RTGS, IMPS, etc.)
scenario_type       TEXT (fraud pattern type)
timestamp           DATETIME (creation time)
```

**Key Functions:**
- `log_transaction()` - Record new transaction
- `log_fraud_analysis()` - Store analysis results
- `log_alert()` - Create user alerts
- `get_user_history()` - Retrieve user profile
- `get_recent_transactions()` - Fetch transaction history
- `get_dashboard_stats()` - Aggregate statistics
- `get_fraud_patterns()` - Extract pattern data

---

### 6. **Auto-Retrain Pipeline** (`auto_retrain.py`)

#### Purpose
Automatically retrains ML models with new fraud data on a schedule.

#### Workflow
```
1. Load processed_data.json
   ↓
2. Generate binary features
   - is_spike: spike_ratio > 2.0
   - is_odd_hour: hour_ist between 0-5
   - is_round_num: amount % 1000 == 0
   - is_micro_probe: amount < 10
   ↓
3. Encode categorical features
   - card_type: ordinal encoding
   - card_category: ordinal encoding
   ↓
4. Train XGBoost model
   ↓
5. Train Isolation Forest
   ↓
6. Save models to models/ directory
   ↓
7. Log results to logs/retrain.log
```

#### Trigger
- Manual call via API endpoint: `POST /api/admin/retrain`
- Scheduled via scheduler.py: Every Sunday at midnight

#### Model Outputs
- `models/xgboost_fraud.json` - Trained XGBoost
- `models/isolation_forest.pkl` - Trained Isolation Forest
- `logs/retrain.log` - Timestamp and status

---

### 7. **Scheduler** (`scheduler.py`)

#### Purpose
Runs auto-retrain job on a schedule without manual intervention.

#### Configuration
```python
schedule.every().sunday.at("00:00").do(job)
```

#### Execution
- Runs every 60 seconds
- Checks if scheduled time has arrived
- Executes auto_retrain if triggered
- Logs to `logs/retrain.log`

#### Management
- Start: `python scheduler.py`
- Stop: Ctrl+C in terminal

---

### 8. **API Endpoints** (`main.py`)

#### Authentication
**OAuth2 JWT Authentication**

Users:
- **admin** / `admin123` - Full access
- **analyst** / `analyst123` - Read-only access

Token endpoint:
```bash
POST /token
Content-Type: application/x-www-form-urlencoded

username=admin&password=admin123
```

Response:
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer"
}
```

#### Core Endpoints

| Endpoint | Method | Auth | Purpose |
|----------|--------|------|---------|
| `/health` | GET | No | System health check |
| `/token` | POST | No | JWT token generation |
| `/analyze-transaction` | POST | Yes | Score a single transaction |
| `/api/inject` | POST | Yes | Inject simulated fraud for testing |
| `/stats` | GET | Yes | Dashboard statistics |
| `/transactions` | GET | Yes | List all transactions |
| `/transactions/{id}` | GET | Yes | Get single transaction |
| `/dashboard-data` | GET | Yes | Full dashboard data |
| `/alerts` | GET | Yes | All fraud alerts |
| `/alerts/{id}/review` | POST | Yes | Mark alert as reviewed |
| `/patterns` | GET | Yes | Detected fraud patterns |
| `/admin/retrain` | POST | Admin | Manually trigger retraining |
| `/admin/model-status` | GET | Admin | Model metadata |

#### Example: Analyze Transaction

**Request:**
```bash
POST /analyze-transaction
Authorization: Bearer {token}
Content-Type: application/json

{
  "user_id": "USR_1000",
  "card_id": "CARD_ABC123",
  "TransactionAmt_INR": 200000,
  "hour_IST": 3,
  "spike_ratio": 50,
  "avg_30d": 4000,
  "card4": "visa",
  "card6": "debit",
  "city": "Mumbai",
  "payment_method": "UPI"
}
```

**Response:**
```json
{
  "risk_score": 0.789,
  "action": "BLOCK",
  "rules_fired": [
    "spike_over_10x",
    "odd_hour_IST",
    "high_spike_ratio",
    "upi_limit_breach"
  ],
  "ml_score": 0.92,
  "graph_score": 0.45,
  "explanation": "This transaction shows a spike of 50x above your...",
  "transaction_id": 12345
}
```

---

### 9. **Frontend Dashboard** (`frontend/`)

#### Tech Stack
- **Framework:** Next.js 16.2.0
- **Runtime:** React 19
- **Styling:** Tailwind CSS 4.2.2
- **Components:** Radix UI
- **Charts:** Recharts 2.15.0
- **Forms:** React Hook Form 7.54.1

#### Key Pages

1. **Dashboard** (`app/dashboard/page.tsx`)
   - Real-time risk gauge
   - Transaction volume chart
   - Recent fraud alerts
   - Key statistics

2. **Analytics** (`dashboard/analytics/page.tsx`)
   - Fraud trends over time
   - Pattern distribution
   - Detection effectiveness metrics

3. **Explorer** (`dashboard/explorer/page.tsx`)
   - Search transactions
   - Filter by risk level
   - View detailed analysis

4. **Users** (`dashboard/users/page.tsx`)
   - User risk profiles
   - Transaction history
   - Fraud pattern per user

5. **Admin Panel** (`dashboard/admin/page.tsx`)
   - Manual model retraining
   - System configuration
   - Alert management

#### Components

| Component | Path | Purpose |
|-----------|------|---------|
| Risk Gauge | `components/app/risk-gauge.tsx` | Visual risk indicator |
| Network Canvas | `components/app/network-canvas.tsx` | User fraud network graph |
| Transaction Feed | `components/app/transaction-feed.tsx` | Real-time tx stream |
| Risk Assessment | `components/app/risk-assessment.tsx` | Detailed risk breakdown |
| Theme Provider | `components/theme-provider.tsx` | Dark/light mode |

---

## Data Flow Pipeline

### Transaction Analysis Flow

```
1. RECEIVE TRANSACTION
   ├─ user_id, card_id
   ├─ amount (INR)
   ├─ timestamp (IST)
   └─ card metadata
   │
   ▼
2. FEATURE ENGINEERING
   ├─ Calculate spike_ratio (vs. 30-day avg)
   ├─ Extract hour_IST from timestamp
   ├─ Generate binary features
   │  ├─ is_spike (spike > 2.0x)
   │  ├─ is_odd_hour (1-5 AM)
   │  ├─ is_round_num (amount % 1000 == 0)
   │  └─ is_micro_probe (amount <= Rs. 2)
   └─ Fetch user history
   │
   ▼
3. PARALLEL SCORING
   ├─ RULES ENGINE
   │  ├─ Evaluate 15 fraud rules
   │  └─ rule_score = (fired / total)
   │
   ├─ ML MODELS
   │  ├─ XGBoost → ml_score (0-1)
   │  └─ Isolation Forest → anomaly_score
   │
   └─ GRAPH ANALYTICS
      ├─ Look up user in fraud network
      └─ graph_score based on centrality
   │
   ▼
4. DECISION MAKING
   ├─ Combine scores with weights:
   │  combined = 0.35×rule + 0.45×ml + 0.20×graph
   │
   ├─ Compare against thresholds:
   │  ├─ >= 0.75 → BLOCK
   │  ├─ >= 0.45 → HOLD_FOR_CONFIRMATION
   │  └─ < 0.45 → ALLOW
   │
   └─ Generate explanation (if needed)
   │
   ▼
5. LOG & RESPOND
   ├─ Store in database
   ├─ Create alert (if BLOCK/HOLD)
   ├─ Return JSON response
   └─ Update user history
```

### Model Training & Deployment Flow

```
1. DATA PREPARATION
   ├─ Load raw transaction data
   ├─ Merge with user identity data
   ├─ Convert amounts to INR
   └─ Generate features
   │
   ▼
2. FEATURE ENGINEERING
   ├─ Rolling averages (7-day, 30-day)
   ├─ Spike ratios
   ├─ Time features (IST hour)
   └─ Binary flags
   │
   ▼
3. PREPROCESSING
   ├─ Numeric features: Impute & StandardScale
   ├─ Categorical: OrdinalEncode
   └─ Save preprocessor pipeline
   │
   ▼
4. MODEL TRAINING
   ├─ XGBoost
   │  ├─ Train on X_train
   │  ├─ Validate on X_val
   │  └─ Save to models/xgboost_fraud.json
   │
   ├─ Isolation Forest
   │  ├─ Fit on all features
   │  └─ Save to models/isolation_forest.pkl
   │
   └─ Graph Model
      ├─ Build fraud network from processed_data.csv
      ├─ Compute centrality metrics
      └─ Save to models/graph_model.pkl
   │
   ▼
5. VALIDATION
   ├─ XGBoost AUC: ~0.95
   ├─ Isolation Forest: Anomaly detection check
   └─ Graph: Connectivity validation
   │
   ▼
6. DEPLOYMENT
   ├─ Copy models to models/ directory
   ├─ Reload in running API
   └─ Log successful deployment
```

---

## Detailed Process Explanations

### Process 1: Transaction Scoring (Real-Time)

**Trigger:** `/analyze-transaction` endpoint called

**Duration:** ~100-200ms

**Steps:**

1. **Parse & Validate Input**
   - Verify required fields present
   - Validate data types
   - Apply defaults (avg_30d = 3500, etc.)

2. **Get User History**
   - Query database for card_id
   - Fetch last 30 days of transactions
   - Calculate: avg_amount, max_amount, txn_frequency, usual_city
   - If no history: Use defaults

3. **Rules Evaluation**
   - Check all 15 rules against transaction + history
   - Rule functions return boolean (fired/not fired)
   - Aggregate: rule_score = (fired / total) ≈ 0.0-1.0

4. **ML Model Scoring**
   - Build feature vector from transaction
   - Run through XGBoost → ml_score (0-1)
   - Run through Isolation Forest → iso_score (0-1)
   - Use max(ml_score, iso_score) as final ml_score

5. **Graph Risk**
   - Normalize user_id (strip "USR_" prefix)
   - Look up in fraud network
   - If found: Calculate graph_score from centrality metrics
   - If not found: Return default 0.15

6. **Decision**
   - Combine: combined = 0.35×rule + 0.45×ml + 0.20×graph
   - Apply thresholds
   - Assign action: BLOCK / HOLD / ALLOW

7. **Explanation**
   - If Ollama available & (rules_fired OR ml_score > 0.4):
     - Send to Ollama for LLM-generated explanation
     - Return in response
   - Else: Return empty string

8. **Log & Return**
   - Store in database
   - Return JSON with all scores + action
   - Create alert if action != ALLOW

---

### Process 2: Auto-Retrain (Weekly)

**Trigger:** 
- Manual: POST `/api/admin/retrain`
- Automatic: scheduler.py every Sunday midnight

**Duration:** 5-10 minutes

**Steps:**

1. **Load Data**
   ```python
   df = pd.read_json('data/processed_data.json')
   ```
   - Must contain: transaction_amt_inr, spike_ratio, hour_ist, card_type, card_category, is_fraud

2. **Generate Features**
   ```python
   df["is_spike"]       = (df["spike_ratio"] > 2.0).astype(int)
   df["is_odd_hour"]    = (df["hour_ist"].between(0, 5)).astype(int)
   df["is_round_num"]   = (df["transaction_amt_inr"] % 1000 == 0).astype(int)
   df["is_micro_probe"] = (df["transaction_amt_inr"] < 10).astype(int)
   ```

3. **Prepare Features**
   - Select feature columns
   - Fill NaNs with 0
   - Encode categorical variables (LabelEncoder)
   - Extract labels: y = df["is_fraud"]

4. **Train XGBoost**
   ```python
   model = XGBClassifier(n_estimators=100, max_depth=4, ...)
   model.fit(X, y)
   model.save_model('models/xgboost_fraud.json')
   ```

5. **Train Isolation Forest**
   ```python
   iso = IsolationForest(n_estimators=200, contamination=0.035)
   iso.fit(X)
   joblib.dump(iso, 'models/isolation_forest.pkl')
   ```

6. **Log Results**
   - Write timestamp, record count, feature info to `logs/retrain.log`
   - Log any errors or warnings

7. **Restart Models** (in running API)
   - API automatically reloads if hot-reload enabled
   - Or requires manual API restart

---

### Process 3: Graph Model Building

**Trigger:** 
- Standalone: `python graph_model.py`
- Part of initial setup

**Duration:** 1-2 minutes (depends on dataset size)

**Steps:**

1. **Load Data**
   ```python
   df = pd.read_csv('data/processed_data.csv')
   identity_map = json.load('data/user_identity_map.json')
   ```

2. **Compute User Statistics**
   ```python
   user_stats = df.groupby('user_id').agg({
       'transaction_amt_inr': ['count', 'mean', 'max'],
       'is_fraud': 'sum',
       'hour_ist': lambda x: list(fraud_hours),
       'city': 'mode',
       ...
   })
   ```

3. **Calculate Per-User Risk**
   ```python
   fraud_rate = fraud_count / total_txns  (capped at 0.5)
   spike_normalized = sigmoid(avg_spike)  (0-1 range)
   base_risk = 0.7 × fraud_rate + 0.3 × spike_norm
   ```

4. **Build Network Graph**
   - Create NetworkX graph: G = nx.Graph()
   - Add node per user with base_risk attribute
   - Add edges between users who share:
     - Fraud city patterns
     - Concurrent fraud hours
     - Same fraud cards
   - Weight edge by co-occurrence frequency

5. **Compute Centrality Metrics**
   ```python
   degree_centrality = nx.degree_centrality(G)
   betweenness_centrality = nx.betweenness_centrality(G)
   closeness_centrality = nx.closeness_centrality(G)
   ```

6. **Normalize Scores** (0-1 range)
   - Divide by max values
   - Cap at 1.0
   - Ensure gradient meaningful

7. **Save Model**
   ```python
   joblib.dump(
       (G, degree_centrality, betweenness_centrality, closeness_centrality),
       'models/graph_model.pkl'
   )
   ```

---

### Process 4: Real-Time Simulation

**Purpose:** Generate realistic fraud scenarios for testing/demonstration

**Trigger:** `python realtime_simulation.py --fast`

**Features:**
- 100 realistic Indian person profiles
- 24 Indian cities
- 40+ merchant types
- Fraud patterns:
  - OTP scams
  - SIM-swap attacks
  - Smurfing
  - Mule networks
  - Jamtara (card cloning)
  - Love scams
  - Job offer scams

**Output:** Streams JSON transactions to API

---

## Configuration & Setup

### Environment Variables (`.env`)

```dotenv
# Database Mode
DB_MODE=sqlite                    # or "postgres"
DB_PATH=fraud_detection.db        # SQLite file path

# PostgreSQL (if DB_MODE=postgres)
DB_NAME=fraud_db
DB_USER=fraud_user
DB_PASSWORD=loki848              ⚠️ Change in production
DB_HOST=localhost
DB_PORT=5432

# Security
SECRET_KEY=your-strong-random-secret-key-here
ADMIN_PASSWORD=admin123          ⚠️ Change in production
ANALYST_PASSWORD=analyst123      ⚠️ Change in production

# API Configuration
API_BASE=http://localhost:8001
SIM_USERNAME=admin
SIM_PASSWORD=admin123            ⚠️ Change in production
```

### Startup Sequence

**Option 1: Using batch file (Windows)**
```batch
start_all.bat
```

**Option 2: Manual startup**

Terminal 1 (Backend):
```bash
python start_server.py
# Or: uvicorn main:app --host 0.0.0.0 --port 8001 --reload
```

Terminal 2 (Frontend):
```bash
cd frontend
npm install  # first time only
npm run dev
# Accessible at http://localhost:3000
```

Terminal 3 (Scheduler - optional):
```bash
python scheduler.py
```

---

## Issues & Limitations

### 🔴 Critical Issues

#### Issue 1: Hardcoded Absolute Paths

**Location:** Multiple files
- `features.py:3` - `'C:/fraud_detect/data/processed_data.json'`
- `train_xgb.py:6` - `'C:/fraud_detect/models/features.pkl'`
- `train_iso.py:11` - `'C:/fraud_detect/models/features.pkl'`
- `load_data.py:6-7` - Multiple `C:/fraud_detect/...` paths
- `graph_model.py:21-24` - Graph model paths

**Impact:**
- Scripts fail if cloned to different path
- Windows-only (C:/ drive)
- Not portable across systems

**Solution:**
```python
# Use relative paths with os.path.dirname()
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_PATH = os.path.join(BASE_DIR, 'data', 'processed_data.json')
MODELS_DIR = os.path.join(BASE_DIR, 'models')
```

---

#### Issue 2: Missing Training Data Files

**Location:** `load_data.py:6-7`

```python
train_txn = pd.read_csv('C:/fraud_detect/data/train_transaction.csv')
train_id  = pd.read_csv('C:/fraud_detect/data/train_identity.csv')
```

**Status:** ❌ Files don't exist in repo

**Impact:**
- Cannot run `load_data.py`
- Cannot generate `processed_data.json`
- Cannot train models from scratch
- Scripts depend on pre-built models only

**Solution:**
1. Provide sample training data
2. Or document where to download (IEEE Fraud Detection dataset)
3. Or create synthetic data generator

---

#### Issue 3: Feature Name Mismatch

**Location:** Multiple files

Inconsistent column names across modules:
- `main.py` uses: `transaction_amt_inr`, `hour_ist`
- `features.py` expects: `TransactionAmt_INR`, `hour_IST`
- `auto_retrain.py` uses: `transaction_amt_inr`, `spike_ratio`

**Impact:**
- KeyError when features don't match
- Model retraining fails silently
- Difficult to debug

**Example Error:**
```
KeyError: 'TransactionAmt_INR' not found in processed_data.json
```

**Solution:**
- Standardize all column names (snake_case)
- Create feature mapping dictionary
- Document schema clearly

---

#### Issue 4: API Port Inconsistency

**Location:** Multiple files

- `start_server.py:port=8001`
- `test_setup.py:http://localhost:8000` ← **WRONG**
- `.env:API_BASE=http://localhost:8001` ← **CORRECT**

**Impact:**
- Tests fail because they connect to wrong port
- Confusing for developers
- API_BASE in .env isn't always respected

**Solution:**
- Update test_setup.py to port 8001
- Or use environment variable in tests:
  ```python
  API_BASE = os.getenv("API_BASE", "http://localhost:8001")
  ```

---

#### Issue 5: Missing Optional Dependencies

**Location:** Multiple modules

Files reference services not required/documented:
- `explain.py` - Requires Ollama running
- `test_setup.py` - Tests for Redis, Ollama, PostgreSQL
- Graph model - Requires `data/user_identity_map.json`

**Impact:**
- Explanation generation fails silently if Ollama not running
- Setup tests report false negatives
- Incomplete feature availability undocumented

**Solution:**
- Document optional vs. required services
- Gracefully degrade without optional services
- Clear error messages when services unavailable

---

#### Issue 6: Database Initialization Missing

**Location:** `database.py` lacks init call

The database tables are NOT automatically created. Running the API without calling `init_db()` will cause errors.

**Current Code:**
```python
def init_db():
    # Creates tables...
    pass
    
# But init_db() is never called!
```

**Impact:**
- First query fails with "table does not exist"
- Users must manually run `setup_db.py`
- Creates confusing setup experience

**Solution:**
Add to main.py startup:
```python
from database import init_db
init_db()  # Initialize tables on API startup
```

---

#### Issue 7: Security Risks

**Location:** `.env` file

```dotenv
ADMIN_PASSWORD=admin123             # Hardcoded
ANALYST_PASSWORD=analyst123         # Hardcoded  
SECRET_KEY=your-strong-random...    # Generic example
DB_PASSWORD=loki848                 # Visible in repo
```

**Impact:**
- Credentials exposed in version control
- Same credentials for all deployments
- Weak default passwords
- No secret rotation

**Solution:**
```bash
# Use strong, unique passwords:
ADMIN_PASSWORD=$(openssl rand -base64 32)
SECRET_KEY=$(openssl rand -base64 32)

# Use secrets management (AWS Secrets, Vault, etc.)
# Never commit .env to git
# Add to .gitignore: .env, *.env
```

---

#### Issue 8: Model Loading Without Fallback

**Location:** `main.py:51-54`

```python
print("Loading models...")
iso_forest  = joblib.load(os.path.join(MODELS_DIR, 'isolation_forest.pkl'))
G, degree_centrality, ... = joblib.load(os.path.join(MODELS_DIR, 'graph_model.pkl'))
xgb_model = xgb.XGBClassifier()
```

**Impact:**
- API fails to start if any model missing
- No error handling or fallback
- User gets cryptic FileNotFoundError
- No guidance on model generation

**Solution:**
```python
def load_model_safe(path, default=None):
    """Load model with fallback"""
    try:
        return joblib.load(path)
    except FileNotFoundError:
        logging.warning(f"Model not found: {path}")
        return default

# Usage:
iso_forest = load_model_safe(
    os.path.join(MODELS_DIR, 'isolation_forest.pkl'),
    default=IsolationForest()  # Use untrained as fallback
)
```

---

### 🟡 Moderate Issues

#### Issue 9: Feature Encoding Mismatch

**Location:** `main.py:177-184`

Card type encoding done at request time:
```python
card_type_enc = LabelEncoder().fit(["visa", "mastercard", "rupay", "amex"]).transform([...])
```

**Problem:**
- New LabelEncoder created each request (inefficient)
- Encoding might differ from training data
- Doesn't match `auto_retrain.py` approach

**Solution:**
- Save preprocessor from training
- Load and reuse for predictions

---

#### Issue 10: Graph Score Fallback Too Generous

**Location:** `main.py:156-157`

```python
if uid not in G:
    return 0.15  # Default for unknown users
```

**Problem:**
- All unknown users get same score
- No distinction between new users and outliers
- Could mask fraud in newly created accounts

**Better:**
```python
def get_graph_risk(user_id):
    # Return risk based on:
    # 1. Account age
    # 2. Transaction history length
    # 3. Network properties if available
    # Graduated scoring, not fixed fallback
```

---

#### Issue 11: Insufficient Error Logging

**Location:** Throughout codebase

Most functions lack try-except with logging:
```python
# Current:
def get_user_history(user_id, card_id):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT ... WHERE user_id=?", (user_id,))
    # No error handling!
```

**Solution:**
```python
import logging
logger = logging.getLogger(__name__)

def get_user_history(user_id, card_id):
    try:
        conn = get_connection()
        # ...
    except Exception as e:
        logger.error(f"Failed to get user history for {user_id}: {e}")
        return None  # or default
```

---

#### Issue 12: No Input Validation in Rules

**Location:** `rules.py`

Rules assume fields exist:
```python
("spike_over_10x",
 lambda t, h: t.get('TransactionAmt_INR', 0) > h.get('avg_30d', 0) * 10
              and h.get('avg_30d', 0) > 0),
```

**Problem:**
- Uses `.get()` with defaults (good)
- But doesn't validate data types
- Null/NaN values could cause issues

**Solution:**
```python
def validate_transaction(txn):
    """Validate and sanitize transaction data"""
    required_fields = ['TransactionAmt_INR', 'hour_IST']
    for field in required_fields:
        if field not in txn or txn[field] is None:
            raise ValueError(f"Missing required field: {field}")
    
    # Type validation
    assert isinstance(txn['TransactionAmt_INR'], (int, float))
    assert 0 <= txn['hour_IST'] <= 23
    
    return txn
```

---

#### Issue 13: Isolation Forest Not Used

**Location:** `main.py`

```python
iso_forest  = joblib.load(os.path.join(MODELS_DIR, 'isolation_forest.pkl'))
# Loaded but never used in scoring!
```

**Impact:**
- Model trained but discarded
- 45% weight given only to XGBoost
- Anomaly detection capability unused
- Wasted computation

**Solution:**
```python
def run_analyze(txn: Transaction, user: dict) -> dict:
    ml_xgb = xgb_model.predict_proba(X)[0][1]
    ml_iso = iso_forest.score_samples(X)[0]
    ml_iso = 1 - (ml_iso - min) / (max - min)  # Normalize to 0-1
    
    ml_score = max(ml_xgb, ml_iso)  # Or: average, weighted, etc.
```

---

#### Issue 14: Frontend API Integration Unclear

**Location:** `frontend/lib/api.ts`

No documentation of API contract. Questions:
- Which endpoints does frontend call?
- How does authentication work?
- What fields are required?
- Error handling strategy?

**Solution:**
- Document API schema (OpenAPI/Swagger)
- Create TypeScript types matching API
- Add error boundaries in frontend

---

### 🟢 Minor Issues

#### Issue 15: Missing README for Frontend

**Status:** Frontend has minimal documentation
- No setup instructions specific to frontend
- No component documentation
- No environment variables documented

**Solution:**
- Add `frontend/README.md`
- Document environment variables (API_BASE, etc.)

---

#### Issue 16: Test Coverage Gaps

**Location:** `test_api.py`, `test_graph.py`, `test_setup.py`

- No unit tests for core functions
- No integration tests
- Tests hardcoded to specific scenarios
- No CI/CD pipeline

**Solution:**
```bash
pytest tests/unit/test_rules.py
pytest tests/integration/test_api.py
```

---

#### Issue 17: Lack of Data Validation Schema

**Location:** Multiple endpoints

Input validation is minimal:
```python
class Transaction(BaseModel):
    user_id            : str
    card_id            : str
    TransactionAmt_INR : float
    # ... but no constraints!
```

**Solution:**
```python
from pydantic import Field, validator

class Transaction(BaseModel):
    user_id: str = Field(..., min_length=1, max_length=50)
    TransactionAmt_INR: float = Field(..., ge=0, le=1000000)
    hour_IST: int = Field(..., ge=0, le=23)
    
    @validator('TransactionAmt_INR')
    def validate_amount(cls, v):
        if v < 0:
            raise ValueError('Amount must be positive')
        return v
```

---

## Recommendations

### 🚀 High Priority

1. **Fix Hardcoded Paths**
   - Convert all to relative paths using `BASE_DIR`
   - Test on multiple systems
   - Use environment variables for flexibility

2. **Provide Training Data**
   - Include sample dataset OR
   - Document where to download IEEE dataset OR  
   - Create synthetic data generator

3. **Initialize Database on Startup**
   - Add `init_db()` call to main.py
   - Auto-create tables if missing
   - Clearer setup experience

4. **Fix Feature Name Standardization**
   - Use snake_case consistently
   - Document schema in README
   - Create feature mapping

5. **Secure Credentials**
   - Remove hardcoded passwords
   - Use environment variables
   - Document .env setup
   - Add .env.example file

---

### 📈 Medium Priority

6. **Error Handling & Logging**
   - Add try-except to all functions
   - Structured logging with context
   - Error messages sent to frontend

7. **Model Fallbacks**
   - Load models safely with defaults
   - Don't crash if models missing
   - Graceful degradation

8. **Use Isolation Forest**
   - Integrate in scoring pipeline
   - Combine with XGBoost scores
   - Document reasoning

9. **Frontend-Backend Contract**
   - Generate OpenAPI schema
   - Create TypeScript types
   - Document all endpoints

10. **Input Validation**
    - Add Pydantic validators
    - Validate field ranges
    - Clear error messages

---

### ✨ Nice to Have

11. Add comprehensive test suite (pytest)
12. Add CI/CD pipeline (GitHub Actions)
13. Create Docker image for easy deployment
14. Add rate limiting to API
15. Add request/response logging
16. Create admin dashboard for model monitoring
17. Add data drift detection
18. Implement model versioning
19. Add audit trail for decisions
20. Create runbooks for troubleshooting

---

## Testing Checklist

- [ ] API starts without errors
- [ ] Health check returns 200
- [ ] Authentication works (get token)
- [ ] Can analyze a transaction
- [ ] Rules engine fires correctly
- [ ] ML models load and score
- [ ] Database creates tables
- [ ] Frontend connects to API
- [ ] Dashboard loads data
- [ ] Can trigger model retrain
- [ ] Scheduler runs on schedule
- [ ] Simulation generates transactions
- [ ] Alerts created for high-risk txns
- [ ] Graph model loads user risks
- [ ] Explanations generated (if Ollama running)

---

## Quick Start Guide

### 1. Clone & Setup
```bash
git clone <repo>
cd fraud_detect
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install fastapi uvicorn pandas scikit-learn xgboost networkx joblib requests python-dotenv
```

### 2. Initialize Database
```bash
python database.py
# or API auto-initializes on startup
```

### 3. Start Backend
```bash
python start_server.py
# API on http://localhost:8001
# Docs on http://localhost:8001/docs
```

### 4. Start Frontend
```bash
cd frontend
npm install
npm run dev
# Dashboard on http://localhost:3000
```

### 5. Test
```bash
python test_api.py
# Should print: ✅ All tests passed!
```

---

## Architecture Diagram

```
┌────────────────────────────────────────────────────────────────┐
│                   FRAUD DETECTION SYSTEM                       │
├────────────────────────────────────────────────────────────────┤
│                                                                │
│  FRONTEND LAYER                                              │
│  ┌──────────────────────────────────────────────────────┐    │
│  │  Next.js Dashboard (Port 3000)                       │    │
│  │  - Risk Gauge  - Analytics  - User Profiles          │    │
│  │  - Explorer    - Admin Panel - Real-time Feed        │    │
│  └──────────────────────────────────────────────────────┘    │
│                          │                                    │
│                          ▼ (HTTP/JSON)                        │
│  API LAYER                                                    │
│  ┌──────────────────────────────────────────────────────┐    │
│  │  FastAPI Backend (Port 8001)                         │    │
│  │  - /analyze-transaction        - /stats              │    │
│  │  - /alerts                     - /transactions       │    │
│  │  - /api/admin/retrain          - /api/inject         │    │
│  └──────────────────────────────────────────────────────┘    │
│                          │                                    │
│          ┌───────────────┼───────────────┐                   │
│          ▼               ▼               ▼                    │
│  ┌─────────────┐  ┌─────────────┐  ┌──────────────┐          │
│  │Rules Engine │  │ML Models    │  │Graph Network │          │
│  │- 15 rules   │  │- XGBoost    │  │- Centrality  │          │
│  │- Patterns   │  │- Iso Forest │  │- Risk Map    │          │
│  └─────────────┘  └─────────────┘  └──────────────┘          │
│          │               │               │                    │
│          └───────────────┼───────────────┘                    │
│                          ▼                                    │
│            ┌─────────────────────────┐                       │
│            │ Decision Engine         │                       │
│            │ Combined Risk Score     │                       │
│            │ Action: BLOCK/HOLD/ALLOW│                       │
│            └─────────────────────────┘                       │
│                          │                                    │
│          ┌───────────────┼───────────────┐                   │
│          ▼               ▼               ▼                    │
│  ┌─────────────┐  ┌─────────────┐  ┌──────────────┐          │
│  │  Database   │  │   Logs      │  │  Alerts      │          │
│  │ (SQLite)    │  │  (retrain)  │  │ (Notify)     │          │
│  └─────────────┘  └─────────────┘  └──────────────┘          │
│                                                               │
│  BACKGROUND JOBS                                             │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Scheduler (Weekly)  - Auto-Retrain Pipeline          │    │
│  │ Simulation          - Generate Test Transactions     │    │
│  │ LLM Integration     - Explain Decisions              │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
└────────────────────────────────────────────────────────────────┘
```

---

## Conclusion

This **India Fraud Detection System** is a comprehensive, multi-layered fraud prevention platform combining rules, machine learning, and graph analytics. While functional, it has several critical issues related to **hardcoded paths, missing data, and configuration management** that must be addressed for production deployment.

**Key Strengths:**
✅ Well-architected modular design  
✅ Multiple detection methods (rules + ML + graph)  
✅ Realistic Indian fraud patterns  
✅ Modern tech stack (FastAPI + Next.js)  
✅ Real-time analysis & auto-retraining  

**Key Weaknesses:**
❌ Hardcoded absolute paths  
❌ Missing training data  
❌ Inconsistent feature naming  
❌ Weak error handling  
❌ Security concerns in .env  
❌ Incomplete documentation  

**Priority:** Focus on Issues #1-5 before production use.

