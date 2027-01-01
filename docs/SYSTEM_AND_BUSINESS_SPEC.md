# Saha — System & Business Rules Specification

This document describes the operational problem, process redesign (AS-IS → TO-BE), role-based access control matrix, core business rules, and data model implemented in **Saha** — a multi-tenant Operational Decision Support SaaS for multi-branch Quick Service Restaurant (QSR) chains.

---

## 1. Business Context & Problem Statement

Multi-branch restaurant chains operate simultaneously across multiple third-party (3P) delivery channels (Yemeksepeti, Trendyol Yemek, Migros Yemek). Regional managers traditionally monitor branches using **aggregate star ratings**, which leaves three operational questions unanswered:

1. **What failed?** Order accuracy, temperature/packaging, delivery speed, product hygiene, pricing perception, or platform support?
2. **Who owns the root cause?** Is the spike caused by a single branch's internal kitchen/shift operation, a single 3P delivery channel's courier/integration failure, or a region-wide central supply/standard issue?
3. **Is it systemic or random noise?** Should management intervene immediately, or avoid premature penalties on a temporary one-month fluctuation?

Without structured attribution, organizations suffer from two recurring managerial errors: **Fundamental Attribution Error** (blaming branch managers for external 3P courier failures) and **Randomness Error** (overreacting to short-lived spikes).

---

## 2. Process Redesign (AS-IS vs. TO-BE)

### AS-IS (Manual Reactive Monitoring)
```mermaid
flowchart LR
    A["3P Platforms<br/>(Scattered Reviews)"] --> B["Manual Reading /<br/>Aggregate Star Rating"]
    B --> C["Subjective Blame<br/>via Chat / Calls"]
    C --> D["Unmeasured Fixes<br/>(No Closed-Loop Tracking)"]
```

### TO-BE (Saha Closed-Loop Operational Workflow)
```mermaid
flowchart LR
    A["3P Review APIs &<br/>POS/KDS Telemetry"] --> B["ABSA + Extractive<br/>Evidence (XAI)"]
    B --> C["Two-Layer Threshold +<br/>Kelley 3-Pillar Engine"]
    C --> D["Agentic AI Advisor +<br/>Monte Carlo Simulation"]
    D --> E["3-Step Action Case<br/>(Plan → Field → Approve)"]
    E --> F["Live Post-Action<br/>Comparison & Calibration"]
    F -. "Updates Confidence &<br/>Prior Multipliers" .-> D
```

---

## 3. Stakeholder & Role-Based Access Control (RBAC) Matrix

Saha enforces four distinct operational roles via JWT claims and FastAPI `require_roles(...)` guards. Branch managers are strictly scoped to their assigned `branch_id`; custom companies are isolated into dedicated tenant databases.

| Capability / Module | Group Manager (`group_manager`) | Branch Manager (`branch_manager`) | Data Analyst (`analyst`) | System Admin (`super_admin`) |
|---|:---:|:---:|:---:|:---:|
| Regional Overview (Map, KPIs, 100% Bar, Trend, Table) | Read (Assigned Region) | — | Read-Only | Read-Only |
| Branch Root-Cause Diagnosis & Evidence Reviews | Read (Region Branches) | Read (Own Branch Only) | Read-Only | Read-Only |
| Generate AI Recommendations & Run Impact Simulations | Read / Execute | — | Read / Execute | Read / Execute |
| Create Action Case (Step 1) & Approve / Request Revision (Step 3) | Full | — | — | — |
| Submit Field Execution Feedback (Step 2) & Update Shift Staffing | — | Full (Own Branch) | — | — |
| Modify Analytical Thresholds & Audit/Correct Telemetry | Read Rules | — | Full | Full |
| Configure Live REST Connectors, CSV Import & ABSA Gold Verification | — | — | Full | Full |
| Manage Regions, Branches, Users & Brand Appearance | — | — | Read / Manage Org | Full |
| **Puhu** Read-Only Assistant (Scoped to User's Role & Tenant) | Scoped Read-Only | Own Branch Read-Only | Scoped Read-Only | Tenant Read-Only |

---

## 4. Core Business Rules Catalog

### BR-01 · Two-Layer Status Classification
Because delivery customers disproportionately leave reviews after negative experiences (reporting bias), absolute complaint rates are naturally elevated. Status is therefore evaluated relative to regional peers using parametric thresholds stored in `analytics_rules`:

- **Anomaly (`anomaly`):** `Δ = branch_rate − region_avg ≥ +4.0 pp` (branch significantly underperforms peers).
- **Region-Wide Chronic (`chronic_region`):** `Δ < +4.0 pp` while `region_avg ≥ 25.0%` (systemic regional issue rather than a single-branch outlier).
- **Normal Band (`normal`):** Both thresholds satisfied; routine monitoring only.

### BR-02 · Kelley 3-Pillar Root-Cause Attribution Matrix
Instead of letting an LLM guess blame from text, root cause is computed deterministically via Kelley's (1973) covariation criteria — **Consensus** (peer comparison), **Distinctiveness** (single 3P platform gap `≥ +15.0 pp` with at least `n ≥ 10` reviews on `≥ 2` valid platforms and low peer-channel baseline), and **Consistency** (`≥ 2` consecutive active months within the trailing 4 active months):

| Diagnosis Class (`kelley_type`) | Status & Consensus | Distinctiveness & Consistency | Responsible Owner |
|---|---|---|---|
| **Branch-Internal Systemic** (`ic_sistemik`) | `anomaly` (`Δ ≥ +4.0p`) | Elevated across multiple platforms AND consistent (`≥ 2` months or `n ≥ 10`) | Branch Manager (Kitchen / Shift Ops) |
| **Single 3P Channel** (`tekil_3p_kanal`) | Any status band with valid gap | One 3P platform `≥ +15.0p` above other platforms while others stay low (Delivery / Support / Packaging categories) | E-Commerce / Platform Management |
| **Central Product / Packaging** (`merkez_tedarik`) | `chronic_region` (`avg ≥ 25%`, `Δ < +4.0p`) | Widespread across channels on *Temperature/Packaging*, *Price/Portion*, or *Taste/Hygiene* | Central QA & Supply Chain |
| **Region-Wide Operational Process** (`bolge_kronik_surec`) | `chronic_region` (`avg ≥ 25%`, `Δ < +4.0p`) | Widespread across channels on *Order Accuracy*, *Delivery Speed*, or *Platform Process* | Regional Operations Standard |
| **Routine Monitoring** (`gecici_izleme`) | `normal` band or non-consistent spike (`n < 10`) | No sustained single-channel gap or recurring streak | Watchlist (No premature sanction) |

### BR-03 · Timestamp Normalization, Rolling Window & Low-Sample Uncertainty
- Public review pages often report relative timestamps ("1 month ago") beyond 30 days, while live REST API connectors provide exact ISO dates (`YYYY-MM-DD`). Both inputs are normalized into calendar month buckets (`month_key = YYYY-MM`) and analyzed over a trailing **8-month rolling window** to prevent artificial weekly clumping while remaining fully compatible with exact API timestamps.
- Monthly/platform cells with fewer than `min_reviews_for_trend` (default `n < 5`) are rendered with dashed connectors and **Wilson 95% binomial confidence intervals** to prevent small-sample misinterpretation.

### BR-04 · Closed-Loop Action Case State Machine
A branch manager cannot self-approve or close an action case. Every case follows a 3-step separation-of-duties workflow:

```mermaid
stateDiagram-v2
    [*] --> waiting_branch_feedback: Step 1 · Group Manager creates plan
    waiting_branch_feedback --> waiting_manager_approval: Step 2 · Branch Manager submits field report
    waiting_manager_approval --> revision_requested: Step 3 · Group Manager requests revision
    revision_requested --> waiting_manager_approval: Step 2 · Branch Manager resubmits
    waiting_manager_approval --> approved_closed: Step 3 · Group Manager approves & closes
    approved_closed --> [*]: Auto-evaluates prediction vs. actual & updates calibration
```

### BR-05 · Multi-Tenant Isolation & Assistant Security
- **Database-Per-Tenant Isolation:** The demo workspace (`qsr_kds.db`) and every custom company created through the Setup Wizard (`backend/tenants/<tenant_id>.db`) run on physically isolated SQLite files routed via JWT `tenant_id` claims and a central `tenants_registry.db`.
- **Read-Only AI Assistant (Puhu):** Puhu operates strictly on pre-filtered, role-scoped read-only snapshots of the caller's own tenant, enforces prompt-injection guardrails, and has zero write/mutation tools.
- **API Abuse Protection:** Sliding-window per-IP rate limits guard AI recommendation (`8 req/min`) and assistant (`15 req/min`) endpoints (`HTTP 429` with `Retry-After`).

---

## 5. Core Data Model (ER Diagram)

```mermaid
erDiagram
    REGION ||--o{ BRANCH : contains
    BRANCH ||--o{ REVIEW : receives
    REVIEW ||--o{ REVIEW_ASPECT : extracted_into
    REVIEW ||--o| ABSA_GOLD_DATASET : verified_as
    BRANCH ||--o{ BRANCH_OPERATIONAL_METRIC : logs_monthly
    BRANCH ||--o{ ACTION_CASE : assigned_to
    ACTION_CASE ||--o{ ACTION_STEP_LOG : tracks_history
    ACTION_CASE ||--o| SIMULATION_RUN : linked_forecast
    BRANCH ||--o{ AI_RECOMMENDATION : caches
    USER ||--o{ ACTION_CASE : creates
    USER ||--o{ AUDIT_LOG : performs
    ANALYTICS_RULE ||--o{ ANALYTICS_RULE_LOG : versions
    DATA_SOURCE_CONNECTOR ||--o{ INGESTION_RUN_LOG : records
```

---

## 6. Non-Functional Requirements & Verification

- **Privacy (KVKK Compliance):** Raw review ingestion strips personal usernames, phone numbers, and contact identifiers prior to storage; only anonymized codes and review text enter the operational database.
- **Explainability (XAI):** Every ABSA classification stores a verbatim `rationale_quote` substring highlighted directly inside the original customer review; human-in-the-loop analyst corrections update live KPIs immediately and feed the verified reference pool.
- **Automated Verification:** Core business rules (Wilson CI, all 5 Kelley attribution paths, Monte Carlo percentile bounds, PBKDF2 password hashing, sliding-window rate limiting, RBAC `401`/`403` enforcement, and multi-tenant DB isolation) are verified via `pytest` (`backend/tests/`).
