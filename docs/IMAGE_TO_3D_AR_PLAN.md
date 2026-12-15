# Image → 3D → AR + QR — Plan & Design (v3 — EASIEST FLOW)

> **Project motto:** User uploads **one image** → system automatically creates a **3D model** → shows it in **AR on mobile** → shares it via **QR code**.
>
> **Status:** PLAN / DESIGN ONLY — awaiting approval to build.
> **Repo analysed:** `sampathd11223344-sys/ar` (branch `arena/6ae01f31-ar`, base `0da7837`)
>
> **Revision history:**
> - **v2 (2026-12-15):** MiConvert ("miconvert") confirmed + honest capability note; ₹0-for-us rule; GLB-only (iPhone 13 verified).
> - **v3 (2026-12-15, this version):** **Stack fixed = Vercel + Firebase (or Supabase)**. **BYO-key dropped as the main flow** — end users cannot be expected to set up API keys. Replaced by the **Gateway model**: shared free quota for everyone + **user pays per generation (UPI/Razorpay)**; we hold ONE provider key server-side and never pay net. **Easiest UX: Google login → upload → model + AR + QR.**

---

## The Easiest Flow (v3 answer — read this first)

```
USER (3 actions, zero technical steps):
  ① Google / phone-OTP login  (1 tap — Firebase Auth)
  ② Upload image
  ③ Done. First 1–2 models/month are FREE.
      (quota over? → pay ₹39 via UPI in-app — Razorpay Checkout)
        │
        ▼
RESULT (in 1–3 min):
  ✅ 3D model preview (orbit/zoom)
  👁  "View in AR" button (scan-on-phone via QR)
  📱 QR code (download/print)
  ⬇  Download GLB (+ OBJ/STL via MiConvert, free)
```

**Why this is the easiest:** no API keys, no third-party signups, no settings — users only know "login + upload". Payment appears only when the free quota runs out, and it's a familiar UPI popup.

**Why this costs us ₹0 — the Gateway model:**

| Consumption | Who funds it | Our cost |
|---|---|---|
| Free quota (1–2 models/user/month ≈ 10 models/month total) | Provider **free tiers** (Tripo 200 credits/mo + Meshy 100 credits/mo) | ₹0 |
| Extra generations (₹39/model) | **End user pays via UPI** → covers API cost (≈ ₹25 / $0.30) + 2% gateway fee | ₹0 net (≈ ₹13 margin per model) |
| Hosting (Vercel) · Backend · DB | Free tiers (Vercel Hobby, Firebase Spark) | ₹0 |
| Auth (Firebase) · Storage (Firebase, 5 GB) | Free tiers | ₹0 |
| AR (`<model-viewer>`) · QR (`qrcode`) · MiConvert glue | Open source / keyless free | ₹0 |
| **TOTAL** | **Users pay for what they generate** | **₹0 — forever** |

We are a **gateway**: money flows from users to the provider through us; we never pay out of pocket.

---

## Table of Contents

1. [What you have today (repo analysis)](#1-what-you-have-today-repo-analysis)
2. [Old process vs new](#2-old-process-vs-new)
3. [User flow & AR format (GLB-only)](#3-user-flow--ar-format-glb-only)
4. [MiConvert ("miconvert") — confirmed + honest note](#4-miconvert-miconvert--confirmed--honest-note)
5. [Gateway cost model (₹0 for us)](#5-gateway-cost-model-0-for-us)
6. [Image-to-3D providers (our server-side key)](#6-image-to-3d-providers-our-server-side-key)
7. [Proposed architecture (v3)](#7-proposed-architecture-v3)
8. [Tech stack — Vercel + Firebase](#8-tech-stack--vercel--firebase)
9. [API design](#9-api-design)
10. [MCP layer](#10-mcp-layer)
11. [Optimisation pipeline (GLB-only)](#11-optimisation-pipeline-glb-only)
12. [AR + QR design](#12-ar--qr-design)
13. [UI / UX design](#13-ui--ux-design)
14. [Security, limits & attribution](#14-security-limits--attribution)
15. [Roadmap](#15-roadmap)
16. [Decisions — confirmed 2026-12-15](#16-decisions--confirmed-2026-12-15)

---

## 1. What you have today (repo analysis)

Repo contains **only 3D model files** — no code, no website, no AR page. 10 static textured GLB scans (2.5–11 MB, Polycam/Hi3D style: `chinnasai`, `guna`, `devimadam`, `saii`, `tree_2`, `realistic_human_heart`, dated captures) + 2 heavy animated glTF (`main.gltf` 21 MB, `walking boy.gltf` 12 MB, base64-embedded) + `models.zip` (duplicate). ~158 MB total.

Findings: no viewer/AR code exists (old "scene" step was manual, off-repo); files too large for mobile AR (target < 3 MB after compression); GitHub is the wrong host for serving models to phones. **The repo is a model library, not an application.**

## 2. Old process vs new

**OLD (9 manual steps):** Polycam capture → process → export → download → GitHub upload → manual scene setup → share (no QR).

**NEW (3 steps):** 1. Upload ONE image → 2. Wait 1–3 min (AI generates 3D + optimises) → 3. Scan QR on mobile → view in AR.

## 3. User flow & AR format (GLB-only)

**Flow:** Login (Google/OTP) → upload image (JPG/PNG/HEIC — HEIC→PNG via MiConvert free glue) → quota check (free ₹0 / else UPI ₹39) → generate with **our server-side key** → optimise (Draco/Meshopt, textures 1024, GLB < 3 MB) → publish to Firebase Storage → result page (3D + AR + QR).

**AR format — GLB only (USER-VERIFIED):** You tested a GLB on an iPhone 13 and it opened in AR. `<model-viewer>` auto-generates USDZ from the GLB on the fly for iOS Quick Look. **No separate USDZ step anywhere.** (Auto-USDZ does not carry animations — fine for static scans; animated = Phase 3.)

## 4. MiConvert ("miconvert") — confirmed + honest note

**Confirmed:** miconvert = MiConvert (miconvert.com). Pricing matches exactly: RapidAPI **BASIC free — 50 req/mo — 20 MB**; PRO $9.99 — 1,500 — 100 MB; ULTRA $29.99 — 6,000 — 200 MB; MEGA $99 — 25,000 — 200 MB. MCP endpoint `https://miconvert.com/mcp` — **keyless, accountless, free**. Tools: `convert_file`, `get_conversion_status`, `list_supported_formats`. REST: Guest ~10/hour (no key), Hobby free key = 100 conversions/mo.

**⚠️ Honest note:** MiConvert is a file **format converter** (1,000+ pairs: PNG↔JPG/WebP/PDF, HEIC→PNG, STEP→STL, GLB→OBJ/FBX, DOCX→PDF…). Its own examples: `png: [jpg, webp, pdf]`, `step: [stl, obj, glb, iges]`. **It does NOT generate 3D models from photos.** So:

| Pipeline need | MiConvert? |
|---|---|
| HEIC→PNG input, GLB→OBJ/STL/FBX downloads, glTF→GLB packing | ✅ free glue |
| **Photo → 3D (AI generation)** | ❌ needs an AI provider (§6) |

*Phase 1 verification: `GET /formats?from=png` — if a `png→glb` pair exists by then, we shorten the pipeline.*

## 5. Gateway cost model (₹0 for us)

**Rules (from you):** ① we never spend a single rupee; ② end users bear generation cost — "we are like a gateway"; ③ users must NOT be asked to set up API keys (too hard); ④ software easily accessible to everyone.

### 5.1 The Gateway model (main design)

```
                    ┌──────────────────────────┐
   user ──upload──▶ │        OUR APP           │ ──generate (our key)──▶ AI provider
   user ◀──model──  │  (gateway, ₹0 net cost)  │ ◀──GLB───────────────── (Tripo/Meshy)
                    └──────────────────────────┘
   user ──UPI ₹39 (only if free quota over)──▶ Razorpay ──▶ covers provider cost + margin
```

- **Free quota:** every logged-in user gets **1–2 free generations/month**. Funded entirely by provider free tiers (Tripo 200 + Meshy 100 credits/mo ≈ 10 models/month shared pool). When the pool empties → "free quota refreshed next month".
- **Pay-as-you-go:** beyond quota → **₹39 via UPI** (Razorpay Checkout: UPI/cards/netbanking). Provider cost ≈ ₹25 ($0.30) + 2% fee → **user payment covers everything; we net ≈ ₹13/model**.
- **One server-side provider key** (env var on Vercel). Users never see keys. If one provider's key runs dry, the abstraction layer switches provider.
- **Viewer mode is always free & keyless:** anyone can open `/m/:id` links + QRs to view in AR — no login, no payment. "Easily accessible to everyone."

### 5.2 Optional escape hatch (Phase 3)

Power users may still "bring your own key" for unlimited free personal generation — small link in settings. Not the main flow.

### 5.3 Zero-payment MVP variant (Phase 1a)

Before Razorpay KYC completes: **free-quota-only mode** (e.g., 3 free models/user/month from the shared free pool) + "quota over → next month" message. Whole motto still works, ₹0 for literally everyone, no payment integration yet. Payments slot in as Phase 1b without re-architecture.

## 6. Image-to-3D providers (our server-side key)

| | **Tripo3D** ⭐ default | **Meshy** (auto-fallback) | **Hunyuan3D hosted** (Phase 3) |
|---|---|---|---|
| Image→3D | ✅ | ✅ | ✅ |
| Free tier | 200 credits/mo (~6–13 models) | 100 credits/mo | 20/day hosted |
| Cost per textured model | ≈ 30 credits ≈ $0.30 ≈ ₹25 | ≈ ₹25–50 | prepaid |
| Output | GLB | GLB | GLB |
| MCP | community | official hosted | MCPBytes |

One `ImageTo3DProvider` interface; config switches provider. The ₹39 price point is set so **any** provider's cost is covered by the user's payment.

## 7. Proposed architecture (v3)

```mermaid
flowchart TB
    subgraph Client["📱 Client — Vercel (free)"]
        LOGIN["Login (Google/OTP)<br/>Firebase Auth"]
        UI["Upload page<br/>+ UPI paywall (if quota over)"]
        VIEW["AR View /m/:id<br/>model-viewer + QR — FREE for everyone"]
        LOGIN --> UI --> VIEW
    end

    subgraph Server["⚙️ Vercel Serverless (free)"]
        API["API routes<br/>/upload /jobs /models /payments"]
        WORKER["Job Worker<br/>generate with OUR key"]
        API --> WORKER
    end

    subgraph Firebase["🔥 Firebase Spark (free)"]
        AUTH["Auth (Google/OTP)"]
        FS[("Firestore<br/>jobs, models, quota")]
        FBS["Cloud Storage<br/>model.glb + poster + qr.png"]
    end

    subgraph Pay["💳 Razorpay (user pays)"]
        UPI["UPI / Cards / Netbanking<br/>₹39 per extra generation"]
    end

    subgraph Providers["🤖 AI providers (our key, user-funded)"]
        TRIPO["Tripo ⭐"]
        MESHY["Meshy fallback"]
    end

    subgraph Glue["🆓 MiConvert (keyless, free)"]
        MICONV["HEIC→PNG · GLB→OBJ/STL/FBX"]
    end

    LOGIN --> AUTH
    UI -- "1. upload image" --> API
    API -- "2. quota check" --> FS
    UI -- "3. pay if needed" --> UPI
    UPI -- "4. webhook verify" --> API
    WORKER -- "5. generate (our key)" --> Providers
    Providers -- "6. raw GLB" --> WORKER
    WORKER -. "7. format glue" .-> MICONV
    WORKER -- "8. optimise + upload" --> FBS
    WORKER -- "9. done" --> FS
    API -- "10. model + QR" --> VIEW

    style LOGIN fill:#e3f2fd,stroke:#1976d2
    style VIEW fill:#e8f5e9,stroke:#388e3c
    style UPI fill:#fff3e0,stroke:#f57c00
    style TRIPO fill:#fff3e0,stroke:#f57c00
    style MICONV fill:#f3e5f5,stroke:#7b1fa2
    style FBS fill:#fce4ec,stroke:#c2185b
```

| Component | Responsibility | Cost |
|---|---|---|
| **Login** | Google/phone-OTP via Firebase Auth — 1 tap | free (50k MAU) |
| **Upload page** | Drag-drop, progress, result + QR | free |
| **AR page** | `/m/:id` — keyless, no login, unlimited views | free |
| **API + Worker** | Quota/payment check → generate (our key) → optimise → publish | Vercel free |
| **Firestore** | users, quotas, jobs, models | free (1 GB) |
| **Firebase Storage** | GLB + poster + QR files | free (5 GB) |
| **Razorpay** | ₹39 UPI paywall for extra generations | 2% per txn (borne by user's payment) |
| **MiConvert** | format glue | keyless free |

## 8. Tech stack — Vercel + Firebase

| Layer | Choice | Free tier |
|---|---|---|
| **Hosting** | **Vercel** (Hobby) — decided | free, HTTPS included |
| **Frontend** | Vite + React (or Next.js) | free |
| **Auth** | **Firebase Auth** — Google + phone OTP (India-friendly) | 50k MAU free |
| **DB** | **Firestore** (users, quotas, jobs, models) | 1 GB free |
| **File storage** | **Firebase Cloud Storage** (GLB/poster/QR) | 5 GB free |
| **Backend** | Vercel serverless functions (Node/TS) | free |
| **Payments** | **Razorpay Checkout** (UPI/cards/netbanking) | signup free, 2% per txn |
| **AR viewer** | `<model-viewer>` (GLB-only) | open source |
| **QR** | `qrcode` client-side | open source |
| **Optimiser** | `gltf-transform` (Draco/Meshopt) | open source |
| **Format glue** | MiConvert MCP / free REST | keyless free |

> **Supabase alternative** (you allowed either): Auth + Postgres + Storage all free (1 GB storage — smaller). Firebase chosen for 5 GB storage + phone OTP + simpler file rules. Swap is contained in one data-access layer.

## 9. API design

```
POST /api/upload        (auth'd, image)         → { jobId }        [quota or payment required]
POST /api/pay           (jobId)                 → Razorpay order   [₹39 when free quota over]
POST /api/pay/verify    (webhook/signature)     → starts the job
GET  /api/jobs/:jobId                           → { status, progress, modelId?, error }
GET  /api/models/:modelId                       → { glbUrl, posterUrl, arUrl, qrUrl, ... }
GET  /api/models/:modelId/qr                    → QR PNG
GET  /m/:modelId                                → public AR page (NO auth, free)
GET  /api/models/:modelId/download?format=obj   → via MiConvert (cached)
GET  /api/me/quota                              → { freeUsed, freeTotal }
```

**Job lifecycle:** `awaiting_payment (if needed) → queued → processing → optimising → done | failed`.

**Firestore (minimal):** `users(uid, plan, freeUsed, freeResetAt)` · `models(id, uid, name, status, provider, glbUrl, posterUrl, arUrl, qrUrl, paid, createdAt)`.

## 10. MCP layer (both free)

- **MiConvert MCP** `https://miconvert.com/mcp` (keyless) — format conversions.
- **Our thin wrapper** (Phase 2) `image-to-3d-ar-mcp`: `create_3d_from_image`, `get_job_status`, `get_model`, `generate_qr`, `convert_model` → whole motto from Claude/Cursor chat.

## 11. Optimisation pipeline (GLB-only)

Raw GLB (5–20 MB) → inspect → simplify (~50–100k tris) → Draco/Meshopt compress → textures 1024/2048 → **target < 3 MB** → poster.jpg. **Output: model.glb + poster.jpg. NO USDZ step.** Tool: `gltf-transform` (free). Phase 0 runs the existing 12 models through this.

## 12. AR + QR design

```html
<model-viewer src=".../model.glb" ar ar-modes="webxr scene-viewer quick-look"
  ar-placement="floor" camera-controls auto-rotate poster=".../poster.jpg"></model-viewer>
```

Android → WebXR (fallback Scene Viewer) · iPhone → Quick Look with **auto-generated USDZ** (your iPhone 13 test ✅) · Desktop → orbit preview. HTTPS + user tap required.

**QR encodes the AR page URL** (`https://<app>/m/<id>`), never the model file. Downloadable PNG, printable, stable URL.

## 13. UI / UX design

```
Screen 1: LOGIN          Screen 2: UPLOAD            Screen 3: PAYWALL (only if quota over)
┌────────────────┐       ┌──────────────────┐        ┌──────────────────┐
│ [ Google ]     │  ──▶  │ Drop image here  │   ──▶  │ Free quota used  │
│ [ Phone OTP ]  │       │ [ Browse ]       │        │ ₹39 via UPI      │
└────────────────┘       │ (HEIC OK)        │        │ [ Pay & Generate]│
                         └──────────────────┘        │ [ Wait for next  │
                                                     │   month (free) ] │
Screen 4: PROCESSING                                 └──────────────────┘
┌──────────────────┐
│ Creating 3D...   │       Screen 5: RESULT            Screen 6: AR VIEW (QR target)
│ ██████░░░░ 60%   │       ┌──────────────────┐       ┌──────────────────┐
│ (~1–2 min)       │  ──▶  │ ✅ 3D preview    │  ──▶  │ model in your    │
└──────────────────┘       │ ┌──────┐ View AR │       │ room — [👁 View  │
                           │ │ QR   │ Download│       │  in AR]          │
                           │ └──────┘ Share   │       └──────────────────┘
                           └──────────────────┘
```

Principles: mobile-first · **zero technical steps for users** · free viewing forever · clear progress + "usually 1–2 min" · honest paywall wording ("pay per model, or free next month") · Telugu + English labels (Phase 3).

## 14. Security, limits & attribution

| Topic | Plan |
|---|---|
| **Provider key** | Server env var on Vercel only. Never exposed to clients. |
| **Payments** | Razorpay signature-verified webhooks; idempotent unlock. |
| **Quota** | Per-user free quota in Firestore (server-enforced); per-IP rate limit on public endpoints. |
| **Files** | JPG/PNG/WebP/HEIC ≤ 20 MB; scanned by Firebase rules + validation. |
| **HTTPS** | Mandatory (WebXR requirement). |
| **Attribution** | Show "File conversion provided by MiConvert.com" next to converted downloads (their license). |
| **Privacy** | Models private-by-default via unguessable IDs; delete option; provider processes images under their policy. |

## 15. Roadmap

### Phase 0 — Existing models → AR (1–2 days, ₹0)
Optimise 12 models GLB-only → Firebase Storage → `/m/:id` pages + QR. **Deliverable: old Polycam models in AR via QR.**

### Phase 1a — MVP free mode (2 weeks, ₹0)
Login (Firebase) → upload → shared free-tier generation (our key) → GLB-only optimise → result + AR + QR. Quota: ~3 free models/user/month. **Deliverable: the motto works end-to-end, zero cost for anyone.**

### Phase 1b — Gateway payments (3–5 days after 1a)
Razorpay ₹39 paywall beyond quota + webhook verify + receipts. **Deliverable: user-pays gateway — we never pay.**

### Phase 2 — MCP layer (3–5 days)
MiConvert MCP + our `image-to-3d-ar-mcp` wrapper → motto from Claude/Cursor chat.

### Phase 3 — Polish
Multi-image to 3D · gallery/history · Telugu UI · BYO-key escape hatch · animations (pre-generated USDZ only if needed) · self-host Hunyuan3D if a free GPU appears.

## 16. Decisions — confirmed 2026-12-15

| # | Topic | Decision |
|---|---|---|
| 1 | MCP | **MiConvert ("miconvert")** — pricing verified. Free/keyless format glue. Honest note: converts formats, does NOT generate 3D from photos. |
| 2 | Cost rule | **₹0 for us ALWAYS.** Gateway model: free quota (provider free tiers) + ₹39 UPI per extra generation (user pays). |
| 3 | User complexity | **No API keys for users.** Google/OTP login + upload only. (BYO-key = optional Phase 3 hatch.) |
| 4 | Stack | **Vercel + Firebase** (Auth + Firestore + Storage). Supabase = sanctioned alternative. |
| 5 | Payments | **Razorpay** (UPI-first, India). Phase 1a works before KYC via free-quota-only. |
| 6 | AR format | **GLB-only** — USDZ dropped (iPhone 13 verified; model-viewer auto-USDZ). |
| 7 | Use case | Persons + objects. |
| 8 | Next step | Approval → Phase 0. |

---

## Appendix — Glossary

**GLB** = binary glTF, our only model format. **USDZ** = Apple AR format — auto-generated by model-viewer on iOS, we don't produce it. **WebXR** = browser AR (Android). **Quick Look** = Apple AR viewer (iOS). **MCP** = Model Context Protocol. **MiConvert** = free keyless format-conversion MCP ("miconvert"). **Gateway model** = users pay per generation via UPI; our provider key is user-funded; we never pay. **BYO key** = user's own API key (optional hatch, not the main flow). **Draco/Meshopt** = GLB compression.

---

## Appendix C — Provider integration: how the model is imported & shown in AR

**The core idea:** Tripo/Meshy return a *temporary* GLB download URL. "Import" = our worker downloads that GLB, optimises it, and re-hosts it permanently on Firebase Storage. The AR page then loads the GLB from *our* storage via `<model-viewer>`.

```
POST image+key ──▶ provider ──▶ task_id
poll GET /task/{id} every 5s ──▶ status success + TEMP GLB URL
download model.glb (import!) ──▶ optimise (<3MB) ──▶ Firebase Storage (permanent)
Firestore saves URLs ──▶ /m/:id <model-viewer src="firebase URL" ar> ──▶ AR on phone
```

### C.1 Generate (server-side, our key)

**Tripo (default):**
```
POST https://api.tripo3d.ai/v2/openapi/task
Authorization: Bearer $TRIPO_API_KEY
{ "type": "image_to_model", "file": "<base64 image or url>" }
→ { "data": { "task_id": "..." } }

GET https://api.tripo3d.ai/v2/openapi/task/{task_id}     (poll every 5s)
→ data.status: queued|running|success|failed
→ when success: data.output.pbr_model = "<temp GLB URL>"   ← textured GLB
```

**Meshy (fallback):**
```
POST https://api.meshy.ai/openapi/v1/image-to-3d
Authorization: Bearer $MESHY_API_KEY
{ "image_url": "<url>", "enable_pbr": true }
→ { "result": "<task_id>" }

GET https://api.meshy.ai/openapi/v1/image-to-3d/{task_id}  (poll every 5s)
→ status: PENDING|IN_PROGRESS|SUCCEEDED|FAILED
→ when SUCCEEDED: model_urls.glb = "<temp GLB URL>"
```

### C.2 Import + publish (the 4 worker steps)

1. **Download** the GLB from the provider's temp URL (expires in ~24h–7d — never link to it directly).
2. **Optimise** with `gltf-transform`: Draco/Meshopt compress + textures → 1024px → final **< 3 MB**.
3. **Upload to Firebase Storage**: `models/{modelId}/model.glb` + `poster.jpg` → permanent public URL (`https://firebasestorage.googleapis.com/v0/b/<bucket>/o/...?alt=media&token=...`).
4. **Write Firestore** doc: `{ glbUrl, posterUrl, arUrl, qrUrl, status: "done" }`.

**CORS note:** set the Storage bucket CORS to allow `GET` from the app origin (one-time `gsutil cors set cors.json`), so `<model-viewer>` can fetch the GLB.

### C.3 AR display (the whole "show in AR" part)

```html
<model-viewer
  src="https://firebasestorage.googleapis.com/.../model.glb"
  ar ar-modes="webxr scene-viewer quick-look"
  ar-placement="floor" camera-controls auto-rotate
  poster="https://firebasestorage.googleapis.com/.../poster.jpg">
</model-viewer>
```

- Android Chrome → **WebXR** in-page AR (fallback: Scene Viewer app with the same GLB).
- iPhone Safari → **Quick Look** (model-viewer auto-generates USDZ from this GLB — iPhone 13 verified ✅).
- Desktop → orbit preview.

So the full chain is: **image → (API) → temp GLB → (download = import) → optimise → Firebase Storage → `<model-viewer>` → AR.** Nothing else is involved.

---

*v3 — 2026-12-15: stack = Vercel + Firebase; easiest flow = login → upload → model + AR + QR (no user API keys); gateway cost model (free quota + ₹39 UPI, user pays). Awaiting approval → Phase 0.*
