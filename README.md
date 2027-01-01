# Saha — Operational Decision Support SaaS for Multi-Branch Restaurants

A multi-tenant Operational Decision Support System built for multi-branch Quick Service Restaurant (QSR) chains. Saha aggregates customer feedback from third-party delivery platforms alongside POS/KDS operational telemetry, separates internal kitchen failures from external platform issues via a deterministic Kelley 3-pillar attribution engine, generates evidence-backed AI action plans with Monte Carlo impact simulation, and tracks closed-loop field execution.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-saha.gbay.tech-171717?style=flat-square)](https://saha.gbay.tech/?src=github)
[![System & BA Spec](https://img.shields.io/badge/Docs-System%20%26%20Business%20Spec-334155?style=flat-square)](./docs/SYSTEM_AND_BUSINESS_SPEC.md)
[![Backend](https://img.shields.io/badge/Backend-FastAPI%20%2B%20SQLAlchemy-009688?style=flat-square)](./backend)
[![Frontend](https://img.shields.io/badge/Frontend-React%2019%20%2B%20TypeScript-3178c6?style=flat-square)](./frontend)
[![Tests](https://img.shields.io/badge/Tests-16%20pytest%20passing-16a34a?style=flat-square)](./backend/tests)

---

## Visual Walkthrough

### Regional Overview · Geospatial Risk Map & 100% Normalized Comparison (Light Mode)
![Regional Overview](./docs/screenshots/01_regional_overview_light.png)

### Branch Root-Cause Diagnosis · 3-Pillar Kelley Engine & Channel Trends (Dark Mode)
![Branch Diagnosis](./docs/screenshots/02_branch_diagnosis_dark.png)

### Agentic AI Advisor & Calibrated Monte Carlo Impact Simulation (Light Mode)
![AI Solution and Impact Simulation](./docs/screenshots/03_ai_solution_simulation_light.png)

### Closed-Loop 3-Step Action Tracking & Puhu Read-Only Assistant (Dark Mode)
![Actions and Puhu Assistant](./docs/screenshots/04_actions_puhu_dark.png)

### Live REST API Data Sources, Demo Scenarios & CSV Import (Light Mode)
![Data Sources](./docs/screenshots/05_data_sources_light.png)

---

## Key Capabilities

- **Two-Layer Anomaly & Kelley 3-Pillar Root-Cause Engine:** Combines peer-relative anomaly/chronic thresholds with deterministic Consensus, Distinctiveness, and Consistency rules to distinguish *Branch-Internal Systemic* issues from *Single 3P Channel*, *Central Product/Packaging*, and *Region-Wide Process* problems — backed by Wilson 95% confidence intervals on low-sample periods.
- **Aspect-Based Sentiment Analysis (ABSA) with Extractive XAI:** Classifies incoming reviews via Gemini structured JSON output into 6 operational categories + sub-issues, mentioned menu items, severity flags, and verbatim `rationale_quote` evidence highlighted directly in the review text, with human-in-the-loop analyst verification.
- **Agentic SQL-RAG Advisor & Calibrated Simulation:** Runs multi-turn tool calling across 6 live database tools (branch profile, peer benchmarks, review archive search, past field notes, OLS cross-regression, and historical calibration) to propose actionable steps; selecting steps runs a calibrated Monte Carlo simulation that updates its Bayesian posterior once post-action reviews arrive.
- **Closed-Loop 3-Step Action Workflow & RBAC:** Enforces separation of duties across 4 roles (`Group Manager`, `Branch Manager`, `Data Analyst`, `System Admin`) with a `Plan → Field Execution → Regional Approval` lifecycle and full audit trail.
- **Multi-Tenant White-Label SaaS:** Isolated SQLite database per company (`tenants_registry.db` + `backend/tenants/<tenant>.db`), 4-step Setup Wizard, custom brand name/logo/accent color/frosted sidebar backdrop focal point, and interactive cross-role `driver.js` onboarding tour.
- **Puhu Read-Only Live Assistant:** Animated pixel-art owl perched in the sidebar that explains methodology and interprets live metrics strictly within the caller's role and tenant boundaries.

---

## Architecture & Repository Layout

```text
saha-ops/
├── backend/
│   ├── app/
│   │   ├── main.py                # FastAPI entrypoint, dynamic CORS, auto-seed, lifespan worker
│   │   ├── analytics.py           # Wilson 95% CI, OLS cross-regression, Kelley 3-pillar engine
│   │   ├── absa_engine.py         # Gemini structured ABSA + extractive rationale classifier
│   │   ├── ai_advisor.py          # Multi-turn agentic SQL-RAG recommendation engine
│   │   ├── ai_tools.py            # 6 read-only database tools exposed to Gemini advisor
│   │   ├── ai_assistant.py        # Puhu read-only, RBAC- and tenant-scoped assistant
│   │   ├── simulation_engine.py   # Calibrated Monte Carlo forecast & Bayesian posterior updates
│   │   ├── ingestion_worker.py    # Async background REST API polling + live ABSA pipeline
│   │   ├── tenants.py             # Per-company SQLite isolation & email-to-tenant registry
│   │   ├── auth.py / rate_limit.py# PBKDF2 hashing, JWT RBAC guards, sliding-window rate limits
│   │   └── routers/               # Modular route handlers (auth, analytics, cases, ai, simulation, ...)
│   ├── tests/                     # 16 automated pytest unit & API integration tests
│   └── seed.py                    # Seeds 3 real anonymized pilot branches + 12 regional peers
├── frontend/
│   └── src/
│       ├── components/            # Untitled UI primitives, ECharts, MapLibre GL, frosted AppShell
│       ├── context/               # Auth, Brand, System-Synced Theme, Toast, Guided Tour
│       └── features/              # Landing & Setup Wizard, Overview, Diagnosis, Actions, Admin, Puhu
├── data/
│   └── reviews_absa.json          # 811 anonymized real pilot reviews (1,473 ABSA aspect records)
├── docs/
│   ├── SYSTEM_AND_BUSINESS_SPEC.md# AS-IS/TO-BE, RBAC matrix, business rules & ER diagram
│   └── screenshots/               # Production Light & Dark screenshots
└── render.yaml                    # Render Web Service deployment blueprint
```

For business rules, RBAC permissions, state transitions, and the ER diagram, see **[docs/SYSTEM_AND_BUSINESS_SPEC.md](./docs/SYSTEM_AND_BUSINESS_SPEC.md)**.

---

## Quick Local Setup

### 1. Backend (FastAPI)
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env   # add GEMINI_API_KEY
python seed.py
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --reload-dir app
```

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. Demo credentials (also available via one-click **"Demoyu Keşfet"**):

| Role | Email | Password |
|---|---|---|
| Group Manager | `mudur@qsr.local` | `123456` |
| Branch Manager | `cebeci@qsr.local` | `123456` |
| System Admin | `admin@qsr.local` | `123456` |

### 3. Run Automated Tests
```bash
cd backend
.venv/bin/pytest -v
```
