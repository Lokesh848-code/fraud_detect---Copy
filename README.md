# India Fraud Detection System

A lightweight, modular fraud-detection platform focused on Indian digital payments. This repository contains:

- a FastAPI backend that scores transactions using rules, ML models and graph analytics
- model training and auto-retraining utilities
- a realistic transaction simulator for integration testing
- a Next.js frontend dashboard (located in `frontend/`)

This README was updated to reflect recent additions and practical notes for running and testing the system.

---

## What's New / Highlights

- Frontend: Next.js 16.2.0 + React ^19 (see `frontend/package.json`). Start locally from `frontend/` with `npm run dev`.
- Backend: `start_server.py` runs the FastAPI app with `uvicorn` on port `8001` by default (auto-reload enabled).
- Auth & Admin: OAuth2/JWT (`/token`) with demo `admin`/`analyst` users; admin endpoints include `/api/admin/retrain` and `/api/admin/model-status`.
- Retraining: `auto_retrain.py` (uses `data/processed_data.json`) and `scheduler.py` (weekly cron-style scheduler) to keep models current.
- Simulation: `realtime_simulation.py` provides many realistic Indian fraud scenarios (Jamtara, SIM-swap, smurfing, mule networks, etc.).

---

## Quick Start (local development)

Prereqs:

- Python 3.8+
- Node.js / npm (for frontend)

Windows example (from repository root):

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt  # if you have it
```

If `requirements.txt` is not present, install minimal packages:

```bash
pip install fastapi uvicorn pandas scikit-learn xgboost networkx joblib requests python-dotenv
```

Start the backend API (development):

```bash
python start_server.py
# or: uvicorn main:app --host 0.0.0.0 --port 8001 --reload
```

Start the frontend (separate terminal):

```bash
cd frontend
npm install
npm run dev
```

Tip: `start_all.bat` may launch both components on Windows.

---

## Running the Simulator and Tests

- Simulator (fast mode):

```bash
# ensure API_BASE points to your running backend if needed
set API_BASE=http://localhost:8001
python realtime_simulation.py --fast
```

- Tests and basic checks:

```bash
python test_api.py
python test_graph.py
python test_setup.py
```

---

## Models, Training & Retraining

- Training scripts: `train_xgb.py`, `train_iso.py`, `graph_model.py`.
- Auto-retrain: `auto_retrain.py` expects `data/processed_data.json` and writes models to `models/xgboost_fraud.json` and `models/isolation_forest.pkl`.
- Scheduler: `scheduler.py` runs the auto-retrain job weekly (Sunday midnight) and logs to `logs/retrain.log`.

Important: some training scripts (e.g. `train_xgb.py`) use absolute paths like `C:/fraud_detect/...` — before running them, either update those paths to your local workspace or run the script after ensuring the expected path exists. Converting scripts to use relative paths or a configurable `MODELS_DIR` is recommended.

---

## Project Layout (quick)

```
.
├─ data/                 # processed datasets and simulator JSON
├─ models/               # trained model artifacts (xgboost/isolation/graph)
├─ frontend/             # Next.js dashboard
├─ logs/                 # retrain and scheduler logs
├─ main.py               # FastAPI app and API endpoints
├─ start_server.py       # helper to start uvicorn and print helpful URLs
├─ auto_retrain.py       # automated retrain pipeline
├─ scheduler.py          # weekly scheduler for auto_retrain
├─ realtime_simulation.py# realistic transaction simulator
└─ tests/ (scripts)      # test_api.py, test_graph.py, test_setup.py
```

---

## Notable Endpoints

- `POST /token` — OAuth2 token (form: username/password)
- `POST /analyze-transaction` — analyze a single transaction payload
- `POST /api/inject` — inject pre-built scenarios
- `POST /api/admin/retrain` — trigger retrain (admin only)
- `GET /api/admin/model-status` — model file existence / size / last-modified

Full API surface is implemented in `main.py` and available under `/docs` when the server runs.

---

## Known Issues & Recommendations

- Path configuration: several scripts assume absolute Windows paths (`C:/fraud_detect/...`). Edit those paths or change scripts to use relative paths (recommended) before running training locally.
- Port mismatch: `start_server.py` launches the backend on port `8001` by default, while `realtime_simulation.py` defaults to `API_BASE=http://localhost:8000`. Set `API_BASE` to match your backend (e.g. `http://localhost:8001`) or pass via environment variables.
- LLM explanations: `explain.py` calls a local LLM endpoint at `http://localhost:11434/api/generate` — the explanation flow falls back if the LLM is not available.
- Secrets: do not commit production secrets. Use environment variables (`SECRET_KEY`, `ADMIN_PASSWORD`, `ANALYST_PASSWORD`) or a secrets manager in real deployments.

---

## Design Notes & Future Work

- Second-brain idea (design-only): consider keeping a human-readable knowledge vault (e.g., an Obsidian vault) that stores experiment metadata, model-version notes, retrain logs, runbooks, and links to artifacts. This is a documentation/ops enhancement (idea documented; not implemented).
- Convert absolute paths to configurable constants or environment variables.
- Add docker-compose for easier local dev (backend + frontend + Postgres + optional LLM).

---

If you'd like, I can:

- create a small `README` section template for Experiment/Model notes
- add a short `CONTRIBUTING.md` and a `run_local.sh` / `run_local.bat` helper that fixes path and env quirks

Which would you prefer next?

