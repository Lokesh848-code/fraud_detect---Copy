# Fraud Shield — Indian Payments Fraud Detection

Fraud Shield is a compact, modular full‑stack platform for detecting fraudulent transactions in Indian digital payments. It combines rule-based checks, supervised ML (XGBoost), unsupervised detectors, and graph analytics with a Next.js admin dashboard.

---

## Tech stack

- Backend: Python 3.8+, FastAPI, Uvicorn, SQLAlchemy, Postgres (`psycopg2-binary`), `python-dotenv`, `python-jose`, `passlib`
- ML & data: pandas, numpy, scikit-learn, xgboost, joblib
- Graph analytics: `networkx` (graph_model.py)
- Frontend: Next.js 16.2, React 19, TypeScript, Tailwind CSS, Radix UI, D3 / Recharts
- Dev & tooling: Node.js, npm / pnpm, PowerShell helper scripts, Git

---

## Key features

- Real-time scoring API (FastAPI) for single and batched transactions
- Hybrid detection: rule-based filters + XGBoost + unsupervised signals
- Graph-based risk scoring to surface mule networks and coordinated fraud rings
- Automated retrain pipeline and weekly scheduler with model artifact output
- Realistic transaction simulator for integration and reliability testing
- Next.js admin dashboard with OAuth2/JWT auth and admin retrain endpoints

---

## Innovations

- Ensemble pipeline that blends domain rules, supervised models, and graph centrality
- Graph construction that weights edges by co‑occurrence and fraud patterns
- Data-driven automated retraining with an integrated scheduler and model artifacts
- Scenario-rich simulator tailored to Indian fraud typologies (SIM-swap, mule networks, Jamtara-style attacks)

---

## Solution approach (brief)

1. Ingest transaction → feature extraction → fast rule checks (reject/flag)
2. Compute ML scores (XGBoost / isolation) and graph-derived signals
3. Aggregate signals into a final risk score and decision
4. Admins trigger retrain and inspect model status; retraining writes artifacts to `/models`

Design priorities: modularity, reproducibility, and ease of local development.

---

## Quick start (local development)

Prereqs: Python 3.8+, Node.js (npm)

Backend (from repo root):

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8001
```

Frontend (separate shell):

```powershell
npm --prefix frontend install
npm --prefix frontend run dev
```

Start both (Windows helper):

```powershell
npm run dev
```

---

## Short layout

- [backend/](backend/) — FastAPI app, training scripts, simulator and tests
- [frontend/](frontend/) — Next.js dashboard and UI components
- [data/](data/) — processed datasets and simulator files
- [models/](models/) — trained model artifacts
- [logs/](logs/) — retrain and scheduler logs

---

If you'd like, I can: add a one-line description to each backend script, generate a minimal `docker-compose.yml`, or shorten any section further.
