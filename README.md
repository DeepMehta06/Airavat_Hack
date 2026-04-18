# 🏥 Aarogya Sampark — Rural Healthcare Intelligence Mesh

> **AI-powered, offline-first healthcare decision support for Community Health Workers (CHWs)**

[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react)](https://reactjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite)](https://vitejs.dev/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3-38BDF8?logo=tailwindcss)](https://tailwindcss.com/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi)](https://fastapi.tiangolo.com/)

---

## 📌 Problem Statement

Rural healthcare workers (CHWs / ASHA workers) operate in resource-constrained environments with poor connectivity, limited diagnostic tools, and complex patient populations. They face three acute challenges:

1. **Postpartum Hemorrhage** — The leading cause of maternal death in rural India, often fatal if not caught within minutes.
2. **TB Non-Adherence** — Tuberculosis patients abandoning treatment creates drug-resistant strains and relapse cycles.
3. **Pesticide Poisoning** — Agricultural workers misidentify exposures, delaying life-saving first-response measures.

**Aarogya Sampark** is a Progressive Web App (PWA) purpose-built to give CHWs an AI co-pilot that works offline, reasons under incomplete data, and communicates in plain local language.

---

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        React SPA (Client)                       │
│                                                                 │
│  ┌ Pages ──────────────────────────────────────────────────┐   │
│  │  Index · Login · Dashboard · Input · Analysis           │   │
│  │  History · SessionDetail · Settings · Onboarding        │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌ Services ───────────────────────────────────────────────┐   │
│  │  ┌─ AI Layer ──────────────────────────────────────┐    │   │
│  │  │  AIProviderManager  (hybrid routing)            │    │   │
│  │  │  ├── OnnxManager   (offline inference)          │    │   │
│  │  │  └── FeatherlessClient (LLM enhancement)        │    │   │
│  │  └─────────────────────────────────────────────────┘    │   │
│  │                                                          │   │
│  │  ┌─ Pillar Agents ─────────────────────────────────┐    │   │
│  │  │  Pillar 1: MaternalHemorrhageAgent              │    │   │
│  │  │  Pillar 2: TBAdherenceAgent                     │    │   │
│  │  │  Pillar 3: PesticideExposureAgent               │    │   │
│  │  │  Pillar 8: ReferralAgent                        │    │   │
│  │  │  Pillar 9: LearningLoggingAgent                 │    │   │
│  │  └─────────────────────────────────────────────────┘    │   │
│  │                                                          │   │
│  │  DecisionEngine · StorageService (IndexedDB)            │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
                          ↕ REST API (/api/*)
┌─────────────────────────────────────────────────────────────────┐
│                     FastAPI Server (Backend)                     │
│  /api/analyze  · /api/sync  · /api/auth  · /api/history        │
│  Twilio OTP service · Neon PostgreSQL (production)              │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🤖 Pillar 1 — Maternal Hemorrhage Agent

### What Is Implemented

| Feature | Status | Location |
|---|---|---|
| Rule-based hemorrhage risk scoring | ✅ Complete | `agents/maternalHemorrhageAgent.ts` |
| ONNX local inference (offline) | ✅ Complete | `ai/onnxManager.ts → inferMaternalHemorrhage()` |
| Featherless LLM enhancement (online) | ✅ Complete | `ai/featherlessClient.ts → triageMaternalHemorrhage()` |
| Hybrid AIProviderManager with fallback | ✅ Complete | `ai/aiProviderManager.ts → analyzeMaternalHemorrhage()` |
| CHW-formatted plain-language output | ✅ Complete | `pillars/maternal/agent.ts → formatForCHW()` |
| Input schema (Vitals + Symptoms + Bleeding Level) | ✅ Complete | `shared/api.ts → MaternalHemorrhageInput` |
| Risk level (Low / Medium / High) + Confidence score | ✅ Complete | `shared/api.ts → MaternalHemorrhageOutput` |
| Urgency escalation (routine / urgent / emergency) | ✅ Complete | `aiProviderManager.ts` |
| Analysis UI with animated risk card | ✅ Complete | `pages/Analysis.tsx` |
| Missing data identification | ✅ Complete | `decisionEngine.ts → identifyMissingData()` |

### Risk Scoring Logic

The agent uses a **two-stage hybrid inference** pipeline:

**Stage 1 — ONNX (always runs, offline-capable):**
```
Risk Score = 0
+ 0.6 if bleeding = "severe"
+ 0.4 if bleeding = "heavy"
+ 0.2 if bleeding = "moderate"
+ 0.3 if systolic BP < 90
+ 0.15 if systolic BP < 100
+ 0.2 if heart rate > 120
→ riskLevel: score > 0.7 = High | > 0.4 = Medium | else Low
```

**Stage 2 — Featherless LLM (when online, enhances results):**
- System prompt uses WHO maternal hemorrhage guidelines
- Input: age, parity, hemoglobin, BP, bleeding presence, comorbidities
- Output: JSON with `riskLevel`, `explanation`, `recommendations`, `confidence`, `missingData`
- LLM result is preferred when `confidence > 75`

**Fallback:** If LLM fails or is offline, the ONNX score is returned with a local-analysis label.

### Recommendations Generated (High Risk)
- EMERGENCY: Call ambulance/hospital immediately
- Establish IV access (two large bore if possible)
- Keep patient lying flat, elevate legs
- Monitor vital signs every 5 minutes
- Count sanitary pads/cloth usage
- Give ORS if conscious

### Input Modes Supported
- ✅ **Manual entry** — Symptoms checklist + custom symptom + vitals form
- ✅ **Voice** — Simulated voice-to-text transcription (Web Speech API hook ready)
- ✅ **Image upload** — File input wired; backend analysis not yet connected

---

## 🫁 Pillar 2 — TB Adherence Agent

### What Is Implemented

| Feature | Status | Location |
|---|---|---|
| Rule-based relapse risk scoring | ✅ Complete | `agents/tbAdherenceAgent.ts` |
| ONNX local inference (offline) | ✅ Complete | `ai/onnxManager.ts → inferTBAdherence()` |
| Featherless LLM enhancement (online) | ✅ Complete | `ai/featherlessClient.ts → analyzeTBAdherence()` |
| Hybrid AIProviderManager with fallback | ✅ Complete | `ai/aiProviderManager.ts → analyzeTBAdherence()` |
| Adherence % scoring (< 60%, < 80%, ≥ 80%) | ✅ Complete | `onnxManager.ts` |
| Days-missed factor | ✅ Complete | `onnxManager.ts` (> 7 days = +0.3 risk) |
| Symptom re-emergence detection | ✅ Complete | Matches cough, fever, night sweats, weight loss |
| Treatment stage risk modifier | ✅ Complete | Weeks 12–24 = higher relapse risk |
| CHW-formatted output (adherence status label) | ✅ Complete | `pillars/tb/agent.ts → formatForCHW()` |
| Dashboard TB monitoring card | ✅ Complete | `pages/Dashboard.tsx` (DOT adherence + completion bars) |
| Missing data prompts (weight, sputum smear) | ✅ Complete | `aiProviderManager.ts` |

### Risk Scoring Logic

**Stage 1 — ONNX (offline):**
```
Risk Score = 0
+ 0.5 if adherence < 60%  |  + 0.3 if < 80%  |  + 0.1 if ≥ 80%
+ 0.3 if days_missed > 7  |  + 0.15 if > 3
+ 0.15 per matched relapse symptom (cough, fever, night sweats, weight loss)
+ 0.2 if treatment week 12–24 (mid-course high-risk window)
→ riskLevel: score > 0.6 = High | > 0.35 = Medium | else Low
```

**Stage 2 — Featherless LLM (when online):**
- Prompt includes: adherence %, days missed, symptoms, treatment duration, weight
- Output: `riskLevel`, `adherenceScore`, `relapseRiskScore`, language-localized `explanation`
- LLM result preferred when `confidence > 70`

### Adherence Status Labels (CHW-Facing)
```
adherenceScore > 80 → "Good adherence"
adherenceScore > 60 → "Fair adherence"
else               → "Poor adherence"
```

### Recommendations (High Risk)
- Contact patient within 24 hours
- Address adherence barriers
- Consider directly observed therapy (DOT)
- Refer to TB clinic for assessment
- Screen for comorbidities

### What Is NOT Yet Done
- ❌ Dose log calendar / medication tracking UI
- ❌ Automated missed-dose alerts / push notifications
- ❌ Asynchronous sync of adherence updates from field

---

## ☠️ Pillar 3 — Pesticide Exposure Agent

### What Is Implemented

| Feature | Status | Location |
|---|---|---|
| Acute & chronic symptom detection | ✅ Complete | `agents/pesticidesExposureAgent.ts` |
| ONNX local inference (offline) | ✅ Complete | `ai/onnxManager.ts → inferPesticideExposure()` |
| Featherless LLM (online, contextual reasoning) | ✅ Complete | `ai/featherlessClient.ts → analyzePesticideExposure()` |
| Hybrid provider with fallback | ✅ Complete | `ai/aiProviderManager.ts → analyzePesticideExposure()` |
| Pesticide class detection (Organophosphate / Carbamate / Pyrethroid) | ✅ Complete | `onnxManager.ts` |
| Occupation-type risk modifier (sprayer/farm_worker = high) | ✅ Complete | `onnxManager.ts` |
| Season-based risk modifier (planting/harvest = higher) | ✅ Complete | `onnxManager.ts` |
| Poisoning probability score (0–1) | ✅ Complete | `shared/api.ts → PesticideExposureOutput` |
| Exposure route (inhalation, dermal, ingestion) | ✅ Complete | `shared/api.ts → PesticideExposureInput` |
| Emergency escalation when severity = High | ✅ Complete | urgency: "emergency" |
| CHW-formatted output with pesticide class name | ✅ Complete | `pillars/pesticide/agent.ts → formatForCHW()` |
| Crop type context field | ✅ Complete | `shared/api.ts` |
| First-response emergency recommendations | ✅ Complete | `aiProviderManager.ts` |

### Risk Scoring Logic

**Pesticide Class Detection (Symptom Matching):**
```
Organophosphate symptoms: tingling, sweating, blurred vision, salivation, muscle twitching, miosis
Carbamate symptoms:       tremor, muscle pain, headache, dizziness
Pyrethroid symptoms:      burning sensation, numbness, itching, tingling

→ Class = highest score group
→ Organophosphate → base +0.5  |  Carbamate → +0.35  |  Pyrethroid → +0.25
```

**Contextual Modifiers:**
```
+ 0.3 if occupation = "sprayer" or "farm_worker"
+ 0.2 if season = "planting" or "harvest"
→ riskLevel: score > 0.65 = High | > 0.35 = Medium | else Low
```

**Stage 2 — Featherless LLM (when online):**
- System prompt: poison control specialist with agricultural pesticide expertise
- Provides: `riskLevel`, `poisoningProbability`, `suspectedPesticideClass`, localized `explanation`
- LLM result preferred when `confidence > 65`

### Emergency Recommendations (High Risk)
- EMERGENCY: Transport to hospital immediately
- Bring pesticide container to hospital
- Decontaminate patient (remove clothes, wash skin)
- If organophosphate: may need atropine/pralidoxime
- Monitor airway and breathing

### What Is NOT Yet Done
- ❌ Local crop-cycle calendar / seasonal data integration
- ❌ Known pesticide brand database lookup
- ❌ Image/label scanning of pesticide containers

---

## 🧠 AI Infrastructure (Cross-Pillar)

### Hybrid AI Provider Manager (`aiProviderManager.ts`)

The `AIProviderManager` singleton implements an **online/offline-aware routing strategy**:

```
                    ┌──────────────────────────┐
                    │   AIProviderManager       │
                    │   isOnline: navigator.onLine │
                    └────────────┬─────────────┘
                                 │
              ┌──────────────────┴──────────────────┐
              ↓ Always                              ↓ If online
     ┌─────────────────┐                  ┌──────────────────────┐
     │   OnnxManager   │                  │   FeatherlessClient  │
     │  (local rules)  │                  │  (LLM/cloud API)    │
     │  Maternal onnx  │                  │  Llama-2-70B model  │
     │  TB onnx        │                  │  JSON responses     │
     │  Pesticide onnx │                  └──────────┬───────────┘
     └────────┬────────┘                             │
              │  baseline score                       │  enhanced result
              └──────────────────┬────────────────────┘
                                 ↓
                         Merge & Return
                    (prefer LLM if confidence ≥ threshold)
```

**Online/Offline Events:** The manager listens to `window.addEventListener("online" | "offline")` to dynamically switch modes.

### ONNX Runtime Manager (`onnxManager.ts`)

- Uses `onnxruntime-web` for browser-based local ML inference
- Plans to load `.onnx` model files from `/public/models/{maternal,tb,pesticide}.onnx`
- Currently uses rule-based scoring as a placeholder (until real ONNX models are available)
- Supports `loadModel()`, `unloadModel()`, `unloadAll()` for memory management

### Featherless Client (`featherlessClient.ts`)

- Calls `https://api.featherless.ai/v1/chat/completions`
- Model: `meta-llama/Llama-2-70b-chat-hf`
- Each pillar has a dedicated system prompt and structured JSON response parser
- Language-aware: responses can be localized to any of `en | hi | ta | te | bn | mr`
- Gracefully falls back to ONNX score on API failure

---

## 🔄 Offline-First Data Layer

### IndexedDB Storage Service (`storage.ts`)

The app persists all data locally using IndexedDB with three object stores:

| Store | Purpose |
|---|---|
| `chwProfiles` | CHW profile (name, region, language preference) |
| `sessions` | Completed analysis sessions indexed by `chwId` and `timestamp` |
| `pendingSessions` | Sessions awaiting server sync |

### Learning & Logging Agent (`pillars/learning/agent.ts`)

A dedicated agent manages the **audit trail and sync queue**:

- `logAction()` — Creates an audit entry for every significant event
- `queueForSync()` — Adds sessions to sync queue when created offline
- `getPendingSync()` — Returns all items still needing to reach the server
- `markAsSynced()` / `markAsFailed()` — Tracks sync status with exponential backoff retry
- `getStatistics()` — Computes local analytics (risk distribution, confidence averages)
- `deleteOldSessions()` — Prunes sessions older than N days to manage storage

### Referral/Escalation Agent (`pillars/referral/agent.ts`)

After every analysis, the referral agent decides next action:

| Risk Level | Action | Urgency |
|---|---|---|
| High | Emergency hospital transport | `emergency` |
| Medium | Visit primary health center in 24–48h | `urgent` |
| Low | Continue home monitoring | `routine` |

Language-localized patient-friendly messages also generated.

---

## 🖥️ Frontend Pages & UX

### Route Map

| Route | Page | Description |
|---|---|---|
| `/` | `Index.tsx` | Landing page / product intro |
| `/login` | `Login.tsx` | Phone number + OTP authentication |
| `/onboarding` | `Onboarding.tsx` | CHW profile setup (name, region, language) |
| `/dashboard` | `Dashboard.tsx` | Overview with maternal, TB metrics, quick ops |
| `/input` | `Input.tsx` | Patient assessment form (3 input modes) |
| `/analysis` | `Analysis.tsx` | AI analysis results with animated risk cards |
| `/history` | `History.tsx` | Session history list |
| `/session/:id` | `SessionDetail.tsx` | Drill-down on a past session |
| `/settings` | `Settings.tsx` | CHW preferences, language, region |

### Input Page — Multi-Modal Capture (`Input.tsx`)

**Three input modes are fully wired:**

1. **Manual Mode** — 14-item common symptoms checklist + custom symptom field + vitals (BP, temperature, heart rate) + clinical notes textarea
2. **Voice Mode** — Tap-to-record UI with animated pulse indicator; simulated transcription populates symptoms and notes
3. **Image Mode** — File picker for wound/skin-condition photos (backend analysis stub present)

### Dashboard (`Dashboard.tsx`)

- **Welcome card** with CHW name, daily task progress, and regional sync score
- **Maternal Health card** — Animated SVG donut showing prenatal coverage %, active cases count, urgent alert count
- **TB Monitoring card** — Animated progress bars for medication adherence (92%) and treatment completion (68%)
- **Offline Ready card** — Live sync status with "Force Re-sync Metadata" button
- **Quick Operations grid** — Add Patient, SOS Alert, Report Gen, Refill Stock

### Analysis Page (`Analysis.tsx`)

- Split-column layout with input form (clinical parameters) on left and results on right
- Results reveal uses Framer Motion `AnimatePresence` with stagger animations
- Risk score card with animated fill bar
- Clinical reasoning list (hypertension, anemia, parity factors)
- Protocol checklist (checkboxes for CHW to mark completed actions)

---

## 🔐 Authentication

- **OTP-based login** via Twilio Verify integration (`backend/app/otp.py`)
- Phone number collection → OTP dispatch → verification → JWT issuance
- Auth context (`services/auth.context.tsx`) provides `useAuth()` hook across app
- `ProtectedRoute` component guards all CHW-facing routes
- Tokens stored in `localStorage`; refresh token rotation supported

---

## 🛠️ Server-Side API

| Endpoint | Handler | Status |
|---|---|---|
| `POST /api/auth/request-otp` | `backend/app/routers/auth.py` | ✅ Twilio integrated |
| `POST /api/auth/verify-otp` | `backend/app/routers/auth.py` | ✅ JWT issued |
| `POST /api/analyze` | `backend/app/routers/misc.py` | ⚠️ Mock responses (agent logic runs on client) |
| `POST /api/sync` | `backend/app/routers/misc.py` | ⚠️ In-memory storage (pending DB persistence) |
| `GET /api/history` | `backend/app/routers/misc.py` | ✅ Basic |

> **Note:** The three clinical agents currently run entirely on the **client side** (in the browser), which is intentional for offline-first operation. The `/api/analyze` endpoint is a server-side fallback stub.

---

## 📊 Shared Type System (`shared/api.ts`)

All types are shared between client and server:

```typescript
// Pillar inputs
MaternalHemorrhageInput  // symptoms, bleedingLevel, BP, HR, temp, pregnancyWeek
TBAdherenceInput         // adherencePercent, daysMissed, symptoms, treatmentDurationWeeks
PesticideExposureInput   // symptoms, occupationType, cropType, season, pesticidesUsed

// Pillar outputs  
MaternalHemorrhageOutput // riskLevel, confidence, explanation, recommendations, urgency, localScore, llmEnhanced
TBAdherenceOutput        // riskLevel, adherenceScore, relapseRiskScore, recommendations
PesticideExposureOutput  // riskLevel, poisoningProbability, suspectedPesticideClass, recommendations

// System types
CHWProfile, Patient, Vitals, PatientInput
Session, AuditLogEntry, SyncQueueItem
ReferralInput, ReferralOutput, DecisionResult
Language: "en" | "hi" | "ta" | "te" | "bn" | "mr"
```

---

## 🚧 What Still Needs to Be Built

### Pillar 1 — Maternal Hemorrhage
- [ ] Real ONNX model file (`public/models/maternal.onnx`) — currently uses rule-based logic
- [ ] Voice-to-text using Web Speech API or Whisper
- [ ] Multi-language output rendering (Hindi, Tamil, etc.)
- [ ] Vitals from connected sensors (Bluetooth integration)

### Pillar 2 — TB Adherence
- [ ] Daily medication check-in UI / dose calendar
- [ ] Push notification reminders for missed doses
- [ ] Async sync of adherence logs when connectivity restored
- [ ] Real ONNX model (`public/models/tb.onnx`)

### Pillar 3 — Pesticide Exposure
- [ ] Seasonal crop cycle calendar with regional data
- [ ] Pesticide brand name → toxicity class lookup table
- [ ] OCR/image scan of pesticide container labels
- [ ] Real ONNX model (`public/models/pesticide.onnx`)

### Cross-Cutting
- [ ] True offline sync with background service worker
- [ ] Real Neon PostgreSQL persistence for sessions
- [ ] Multi-language UI rendering using i18n library
- [ ] CHW-to-CHW regional data sharing

---

## 🚀 Running Locally

```bash
# Install dependencies
pnpm install

# Copy environment variables
cp .env.example .env
# Fill in: VITE_FEATHERLESS_API_KEY, TWILIO_*, DATABASE_URL, JWT_SECRET

# Start development servers (FastAPI on 8000, Vite on 5173)
pnpm dev
```

### Environment Variables

| Variable | Purpose |
|---|---|
| `VITE_FEATHERLESS_API_KEY` | Featherless.ai API key for LLM calls |
| `VITE_FEATHERLESS_API_URL` | Featherless API base URL (default: `https://api.featherless.ai/v1`) |
| `TWILIO_ACCOUNT_SID` | Twilio account for OTP SMS |
| `TWILIO_AUTH_TOKEN` | Twilio auth token |
| `TWILIO_PHONE_NUMBER` | Twilio sender number |
| `DATABASE_URL` | Neon PostgreSQL connection string |
| `JWT_SECRET` | JWT signing secret |

---

## 🧪 Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18 + TypeScript + Vite |
| Routing | React Router 6 (SPA mode) |
| Styling | TailwindCSS 3 + custom CSS tokens |
| Animation | Framer Motion |
| UI Components | Radix UI + Lucide Icons |
| State/Data | TanStack Query v5 |
| Local DB | IndexedDB (via custom service) |
| Local ML | ONNX Runtime Web |
| LLM Provider | Featherless.ai (Llama-2-70B) |
| Backend | FastAPI (Python) |
| Auth | Twilio OTP + JWT |
| Database | Neon PostgreSQL |
| Package Manager | pnpm |

---

## 📁 Project Structure

```
client/
├── pages/           # Route components
│   ├── Index.tsx    # Landing
│   ├── Login.tsx    # OTP auth
│   ├── Dashboard.tsx# CHW overview
│   ├── Input.tsx    # Patient input (3 modes)
│   ├── Analysis.tsx # AI results display
│   ├── History.tsx  # Past sessions
│   └── ...
├── services/
│   ├── agents/      # Rule-based agents (legacy)
│   │   ├── maternalHemorrhageAgent.ts
│   │   ├── tbAdherenceAgent.ts
│   │   └── pesticidesExposureAgent.ts
│   ├── pillars/     # New agent architecture
│   │   ├── maternal/agent.ts    # Pillar 1
│   │   ├── tb/agent.ts          # Pillar 2
│   │   ├── pesticide/agent.ts   # Pillar 3
│   │   ├── referral/agent.ts    # Pillar 8
│   │   └── learning/agent.ts   # Pillar 9
│   ├── ai/
│   │   ├── aiProviderManager.ts # Hybrid routing
│   │   ├── onnxManager.ts       # Local inference
│   │   └── featherlessClient.ts # Cloud LLM
│   ├── decisionEngine.ts        # Multi-agent orchestration
│   ├── storage.ts               # IndexedDB wrapper
│   └── auth.context.tsx         # Auth state
├── components/ui/   # Radix-based component library
└── global.css       # TailwindCSS design tokens

backend/
├── app/
│   ├── main.py      # FastAPI app and SPA serving
│   ├── db.py        # SQLite access layer
│   ├── otp.py       # Twilio/dev OTP service
│   └── routers/     # /api route handlers
├── schema.sql       # SQLite schema
└── requirements.txt # Python dependencies

shared/
└── api.ts           # Shared TypeScript types
```

---

## 🤝 Contributing

This is a hackathon project targeting rural healthcare delivery in India. For questions or contributions, please open an issue or submit a pull request.

---

*Built for the Airavat Hackathon — Rural Healthcare Intelligence Mesh challenge.*
