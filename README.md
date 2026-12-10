# AVENZA

**Smarter Supply. Healthier Futures.**  
*Intelligent Healthcare Supply Network*

AVENZA is an explainable healthcare supply chain intelligence platform that predicts medicine stockouts, detects batch-level expiry exposure, recommends constraint-verified inter-facility redistributions, calculates net procurement requirements, and enables interactive crisis stress-testing.

> **Simulated Data Disclaimer:** All healthcare facilities, inventories, batch expiries, consumption histories, supplier lead times, and calculated impact metrics in this demonstration environment are deterministic simulated datasets. They do not represent real clinical, patient, or financial outcomes.

---

## Problem Statement

Healthcare facilities frequently experience acute medicine stockouts while neighboring facilities hold excess stock that risks expiring unused. Without coordinated network intelligence, facilities face:

- Unexpected stockouts of critical care and chronic medicines.
- Avoidable expiration wastage of unused batch inventory.
- Fragmented manual transfer coordination and delayed procurement.
- Poor visibility into batch-level shelf life and incoming deliveries.

## Solution Overview

AVENZA connects healthcare facilities across a unified analytical layer that moves beyond passive inventory dashboards to explainable supply decisions:

1. **Predictive Stockout Intelligence** — Computes weighted moving average demand (`30d/14d/7d` + recent spike adaptation), evaluates an honest 7-day holdout MAE backtest, excludes expired batches, simulates day-by-day depletion including scheduled transfers and purchase orders, and assigns risk tiers (`Critical: 0–3d`, `High: 4–7d`, `Moderate: 8–14d`, `Low: >14d`).
2. **Medicine Expiry Intelligence** — Allocates consumption across batches using **FEFO (First-Expired, First-Out)** so units are never double-counted, separating **confirmed wastage** (already expired) from **potential wastage** (at-risk unexpired units) and **recoverable units**.
3. **Smart Medicine Redistribution Engine** — Matches surplus donor batches to shortage receivers while strictly enforcing 7 constraints: donor safety stock retention, actual receiver demand, unexpired stock, shelf-life survival across transit, arrival prior to receiver stockout, quantity bounds, and donor shortage prevention. Supports one-click **Approve** and **Reject** actions with instant inventory and risk recalculation.
4. **Intelligent Procurement Planning** — Calculates `Reorder Point = (Average Daily Demand × Supplier Lead Time) + Safety Stock` and subtracts incoming POs, approved transfers, and feasible network redistributions to prevent unnecessary ordering.
5. **Supply Chain Crisis Simulator** — Runs isolated what-if scenarios (*Sudden Demand Surge*, *Supplier Delivery Delay*, *Temporary Facility Disruption*, *Transportation Delay*, *Combined Supply-Chain Crisis*) on a temporary scenario state with before-and-after comparisons and one-click **Reset Simulation**.

---

## System Architecture

```text
React + Vite + Tailwind + Recharts (frontend/)
        │  REST / JSON (VITE_API_BASE_URL or Vite /api proxy)
        ▼
FastAPI Routers (backend/app/routes/)
  ├── dashboard.py      → Command Center metrics & impact summary
  ├── facilities.py     → Facility network & node inspector
  ├── inventory.py      → Batch-level inventory & daily consumption history
  ├── intelligence.py   → Stockout predictions & FEFO expiry analysis
  ├── redistribution.py → Feasible/infeasible transfers + approve/reject
  ├── procurement.py    → Net reorder points & purchase order creation
  └── simulation.py     → Isolated crisis simulation & reset
        │
        ▼
Business Intelligence Services (backend/app/services/)
  ├── forecasting.py    → WMA demand, 7d holdout MAE, day-by-day depletion
  ├── expiry.py         → FEFO batch allocation & wastage separation
  ├── redistribution.py → Haversine transit + 7-constraint optimizer
  ├── procurement.py    → Net-of-transfer reorder point calculator
  ├── simulation.py     → Baseline vs. simulated state comparison
  └── network_engine.py → Unified orchestration & impact calculation
        │
        ▼
SQLAlchemy ORM (SQLite local default / PostgreSQL via DATABASE_URL)
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for detailed algorithm notes and sample crisis scenarios.

---

## Technology Stack

- **Frontend:** React.js, Vite, Tailwind CSS, Recharts, Lucide React, Axios, React Router
- **Backend:** Python, FastAPI, SQLAlchemy, Pydantic, Pandas, NumPy, Pytest
- **Database:** SQLite (local development) / PostgreSQL-ready via `DATABASE_URL`

---

## Local Setup Instructions

### 1. Backend Setup

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

- On startup, AVENZA initializes tables and seeds an unpopulated database with 3 facilities, 3 suppliers, 7 medicines, near-expiry and expired batches, and one incoming purchase order. The seed creates 30 days of consumption history for each of 12 facility–medicine pairs, for 360 daily records in total.
- Interactive API documentation is available at `http://127.0.0.1:8000/docs`.

### 2. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

- Open `http://localhost:5173`. Vite proxies `/api/*` requests directly to `http://127.0.0.1:8000`.

### 3. Run Automated Tests

```bash
backend\.venv\Scripts\pytest -v backend\tests\test_avenza_engine.py
```

---

## Environment Configuration

- **Backend (`backend/.env.example`)**
  - `DATABASE_URL`: Defaults to `sqlite:///./avenza.db`. Set to a PostgreSQL URL for production.
  - `CORS_ORIGINS`: Comma-separated allowed origins (e.g., `https://avenza.vercel.app`).
- **Frontend (`frontend/.env.example`)**
  - `VITE_API_BASE_URL`: Leave blank locally to use the Vite proxy; set to your Render backend URL in production.

---

## Demo Walkthrough for Judges

0. **Landing Page (`/`) → Sign In (`/login`)**: The public landing page previews the seeded network with 3 facilities, 3 suppliers, 7 medicines, and 30 days of consumption history. Press **Sign in** — or a role's *Sign in as …* link — to open `/login`. Pick a role on the sign-in card to auto-fill its demo credentials, then click **Sign in**. All intelligence and operational API routes require a valid JWT Bearer token.

   | Role | Email | Password |
   | --- | --- | --- |
   | Network Administrator | `admin@avenza.health` | `AvenzaAdmin2026!` |
   | Hospital Inventory Coordinator | `coordinator@avenza.health` | `AvenzaCoord2026!` |
   | Procurement Officer | `procurement@avenza.health` | `AvenzaProc2026!` |

1. **Overview (`/dashboard`)**: Review network KPIs, risk distribution, expiry exposure, and estimated impact metrics.
2. **Facilities (`/facilities`)**: Inspect the interactive facility topology map and active feasible transfer corridors.
3. **Inventory (`/inventory`)**: Filter medicines, inspect batch-level expiries, and view 30 days of historical consumption for each seeded facility–medicine pair.
4. **Stockout Intelligence (`/stockouts`)**: Click any row to inspect the WMA demand forecast, 7-day holdout MAE, and exact calculation basis.
5. **Expiry Intelligence (`/expiry`)**: Compare *Confirmed Wastage* (expired batches excluded from usable stock) vs. *Potential Wastage* (FEFO projection) and *Recoverable Units*.
6. **Redistribution (`/redistribution`)**: Review ranked feasible proposals and the *Blocked / Infeasible Checks* tab (showing batches blocked due to transit expiry or safety-stock rules). Click **Approve** on a feasible transfer (e.g., Epinephrine from Mercy Regional to St. Jude) and watch stockout runway recalculate immediately.
7. **Procurement (`/procurement`)**: Review reorder points net of incoming POs and peer transfers, and confirm a Purchase Order.
8. **Crisis Simulator (`/simulator`)**: Only the Network Administrator can open the Crisis Simulator, run scenarios, or reset them. As the administrator, run a `+40% Demand Surge` or `Combined Supply-Chain Crisis` to compare baseline and simulated impact, then click **Reset Simulation** to restore the baseline without altering inventory. The Hospital Inventory Coordinator and Procurement Officer can still see the simulation status banner.

---

## Deployment (Render + Vercel)

- **Backend (Render):** Use `render.yaml` (`rootDir: backend`, `uvicorn app.main:app --host 0.0.0.0 --port $PORT`). Configure a managed PostgreSQL database via `DATABASE_URL` or a persistent disk—do not rely on an ephemeral local SQLite filesystem in production. Set `CORS_ORIGINS` to your deployed Vercel URL.
- **Frontend (Vercel):** Set root directory to `frontend`, build command `npm run build`, output directory `dist`, and environment variable `VITE_API_BASE_URL` pointing to your Render backend URL (`frontend/vercel.json` handles SPA rewrites).
