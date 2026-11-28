# CareFlow — 2-Minute Live Hackathon Demo Script

> **Pre-Demo Setup:** Run `npm run dev` inside `Hackathon/`. Open **two browser tabs** (or side-by-side windows):
> - **Tab 1:** `http://localhost:5173/#triage` (Triage & Reception Command Desk)
> - **Tab 2:** `http://localhost:5173/#display` (Privacy-Safe Waiting Room TV)
> - Click **Reset Demo** right before judges arrive so you start from the clean mid-morning bottleneck state.

---

### 0:00 – 0:25 · The Problem & Live Hospital Snapshot (`#triage`)
- **Say:** *"Hospital waiting times spike for three reasons: blind first-in-first-out queues, departmental bottlenecks, and zero transparency for waiting patients. CareFlow fixes all three in real time."*
- **Show:** Point to the **Executive Flow Analytics Strip** and **Department Load Bars**:
  - Overall **Avg Predicted Wait: ~14 min**, with **General OPD congested at ~22 min** while **Fast-Track suites are wide open at ~2 min**.
  - Point out the live **Bottleneck Alert Banner** automatically detecting 3 Green-tier patients (`CF-106`, `CF-107`, `CF-108`) sitting in General OPD.

### 0:25 – 0:50 · 1-Click Bottleneck Resolution (`#triage`)
- **Action:** Click **1-Click Optimize Queue** on the Bottleneck Banner.
- **Show:** Immediately point to the numbers dropping live:
  - **Avg Predicted Wait plunges from ~14 min → ~5 min** (over 60% reduction!).
  - **General OPD drops from ~22 min → ~3 min**, saving **78 cumulative patient-minutes** in one click, and the red bottleneck bar turns green.

### 0:50 – 1:20 · Smart Patient Check-In & Emergency Prioritization (`#patient`)
- **Action:** Switch to **Patient Portal** (`#patient`).
  1. Fill in a quick patient (e.g., *Alex Rivera*, Age `58`), choose **Chest Pain or Pressure**, set Pain to `9/10`, and check the red flag **Severe chest pain or pressure**.
  2. Click **Check In & Get Live Queue Token**.
- **Show:**
  - Instant **Critical (Red · ESI 1)** token minted (`CF-111`), routed directly to **Emergency Bay** at **Queue #1 (ETA ~2 min)**.
  - Point out the **5-Step Clinical Journey Stepper** and **Live Wait-Time Transparency** card explaining *why* they were prioritized.

### 1:20 – 1:45 · Clinician Call-In, Discharge & Multi-Screen SSE Sync (`#clinician` + `#display`)
- **Action:** Switch to **Clinician Rooms** (`#clinician`).
  1. On **Emergency Bay 2 (`ER-02`, Available)**, click **Call CF-111**.
  2. Switch briefly to **Tab 2 (`#display` — Waiting Room TV)**: show `CF-111 → ER-02` appearing live under **Now Serving** with **zero patient names** (privacy-safe!).
  3. Return to `#clinician`, click **Complete & Discharge Patient** on any occupied room, and show the room instantly freeing up and recalculating ETAs for everyone behind.

### 1:45 – 2:00 · Stress-Test Close (`#triage`)
- **Action:** Click **Surge (+5)** in the Flow Simulator toolbar to prove CareFlow handles sudden rush-hour waves dynamically, surfacing fresh bottleneck recommendations in milliseconds.
- **Close:** *"With smart triage at intake, predictive multi-room ETAs, and 1-click load balancing, CareFlow turns chaotic waiting rooms into calm, measurable clinical flow."*
