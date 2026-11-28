Team name        : DualCore
Member names      :MNF.Hamasath , N.Dharsha
GitHub usernames  : HamasathNuhuman,  Dharsha Namasivayam

# CareFlow — Reducing Hospital Waiting Times

**Track:** `04 · PS-05 · HEALTHCARE`  
**Goal:** Faster clinical patient flow through automated acuity triage, dynamic multi-room wait-time prediction, smart care-path routing, bottleneck diversion, and live patient transparency.

---

## Quick Start (100% Local & Offline-Ready)

```powershell
# 1. Install dependencies (root, server, client)
npm run install:all

# 2. Launch backend API + Vite frontend together
npm run dev
```

- **Frontend App:** `http://localhost:5173`
  - Triage & Reception Desk: `http://localhost:5173/#triage`
  - Patient Portal & Self Check-In: `http://localhost:5173/#patient`
  - Clinician & Room Board: `http://localhost:5173/#clinician`
  - Privacy-Safe Waiting Room TV: `http://localhost:5173/#display`
- **Backend API & SSE Stream:** `http://localhost:4000/api/health`

---

## Core Capabilities

1. **Automated Symptom Triage & Care-Path Routing (`server/src/services/triageEngine.ts`)**
   - Evaluates symptom clusters, pain score, patient age risk, and emergency red flags into **Red / Amber / Green** acuity (ESI 1–5) and routes patients to `Emergency Bay`, `General OPD`, `Fast-Track Minor Care`, or `Diagnostics First`.
2. **Anti-Starvation Priority Queue & Predictive ETA (`server/src/services/queueEngine.ts`)**
   - Combines clinical acuity weights with per-minute wait aging so critical cases go first while lower-acuity patients never starve.
   - Simulates multi-room turnarounds (`AVAILABLE`, `OCCUPIED`, `TURNOVER`) to output explainable wait estimates and transparent `etaReason` messages.
3. **Bottleneck Detection & 1-Click Load Balancing**
   - Detects overloaded departments (e.g., General OPD backlog while Fast-Track suites are open) and computes exact wait minutes saved per diverted patient.
4. **Real-Time Multi-Screen Sync via Server-Sent Events (`/api/stream`)**
   - Actions in any role tab immediately push updated snapshots to every open view (Patient Tracker, Triage Desk, Clinician Board, and Waiting Room TV).

---

## Architecture

```
Hackathon/
├── shared/types.ts                  # Shared clinical models, symptom & red-flag catalogs
├── server/src/
│   ├── data/seedData.ts             # Deterministic mid-morning hospital dataset
│   ├── services/triageEngine.ts     # Acuity & care-path routing rules
│   ├── services/queueEngine.ts      # Priority scoring, multi-room ETA & bottleneck engine
│   ├── services/hospitalStore.ts    # Stateful store, simulator & SSE broadcaster
│   └── routes/api.ts                # REST & SSE API endpoints
└── client/src/
    ├── api/careflowApi.ts           # Typed API client
    ├── hooks/useHospitalStream.ts   # Live SSE subscription hook
    ├── components/                  # FlowAnalyticsStrip & ClinicalBadges
    └── views/                       # Triage, Patient Portal, Clinician Board, Lobby TV
```

## UI Design System
Warm, calming wooden-inspired healthcare palette:
- **Primary (Walnut):** `#6B4226` · **Secondary (Light Oak):** `#C49A6C`
- **Background (Warm Cream):** `#F7F1E8` · **Cards (Soft Beige):** `#E8D8C3`
- **Accent (Muted Terracotta):** `#B87555` · **Text (Dark Espresso):** `#35251C`
- **Clinical Semantics Reserved:** Red (Critical / Bottleneck), Amber (Urgent / Turnover), Green (Standard / Available / Ready).
