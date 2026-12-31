# SignMirror

**Round-trip quality assurance lab for AI-generated and recorded American Sign Language (ASL) videos.**

Built for the **Sign-Speak IRIS 5 Hackathon** · Live demo: **[https://signmirror-seven.vercel.app](https://signmirror-seven.vercel.app)**

---

## Why SignMirror? — The High-Confidence Trap

Organizations increasingly use AI avatars to turn English notices into ASL videos without an easy way to verify whether the signing conveys the intended meaning. Raw model confidence scores alone cannot guarantee safety:

- Input: `"Hello, I need help finding the pharmacy."` → generated with `slg.3.md` → blind back-translated by **all three IRIS 5 tiers** (`glance`, `view`, `gaze`) as **`"Hello, I need help finding a doctor."` at 99.7% confidence**.
- Input: `"The meeting starts at 3 PM. Please come to the library."` → read back by `iris.5.gaze` as **`"The meeting starts at 2:00 p.m."` at 97.9% confidence**.
- Input: `"No peanuts in this room. Do not bring nuts."` → high neighborhood density (`ND=16` in ASL-LEX 2.0) caused all three tiers to misread `"peanuts"` as `"secrets"` or omit it.

SignMirror flips IRIS 5 into a **blind pre-publish QA referee** so teams catch critical meaning drift before videos reach the Deaf community.

---

## Key Features

- **Zero-Cost Instant Offline Preflight (`ASL-LEX 2.0`)**: As you type, a local **2,132-sign ASL-LEX 2.0** index flags out-of-vocabulary words, fragile fingerspelling codes, and known drift hazards before spending any Sign-Speak API credit.
- **One-Click Pre-Generation `Rewrite for ASL` (+ `Undo`)**: Simplifies flagged notices into natural, grammatically complete plain English grounded in ASL-LEX 2.0 via Gemini 4 Hydrogen (`POST /api/preflight-rewrite`) *before* generating a video.
- **4-Step Blind Round-Trip Pipeline**:
  1. Generate an ASL avatar video (`slg.3.md`, female or male avatar), or upload an existing MP4/WebM/MOV clip (≤ 25 MB) via **Audit Video**.
  2. Stage the video through `POST /v1/files`.
  3. Blind back-translate with `iris.5.gaze`, `iris.5.view`, or `iris.5.glance` (optional parallel **Dual-Model Cross-Check** compares two tiers side-by-side).
  4. Audit strict semantic equivalence using word-level LCS diff, synonym-aware matching, deterministic negation/number/time/trap locks, and a grounded **Gemini 4 Hydrogen** referee (automatic fallback to `gemini-3.8-flash` and a built-in deterministic rule engine).
- **Safe Split Mode**: Locks fragile fingerspelling details (`FLIGHT 204`, `TO BOSTON`, `GATE B12`, exact times) as high-contrast visual fact chips on screen while the avatar signs a short, verified core alert.
- **Honest Human-Interpreter Escalation**: On life-critical warnings where round-trip signing fails (e.g., peanut allergies), SignMirror halts and explicitly recommends escalating to a **certified human ASL interpreter**.
- **Everyday Workflow & Export Kit**: Opens to a clean blank editor, persists up to 20 audit sessions in browser `localStorage`, and exports the MP4 clip, verdict-matched HTML badge, structured JSON report, or a single-page printable audit certificate.

---

## Sign-Speak v1 API Integration

All Sign-Speak API requests execute strictly server-side in [`src/lib/sign-speak.ts`](src/lib/sign-speak.ts) against `https://api.sign-speak.com/v1` with Bearer authentication and `Idempotency-Key` headers (secrets are never sent to the browser).

| Endpoint | Model / Parameters | Role in SignMirror |
| :--- | :--- | :--- |
| `POST /v1/sign/generations` | `slg.3.md`, `avatar: default-female \| default-male` | Generates ASL avatar videos from original or rewritten notices |
| `GET /v1/sign/generations/{id}` | Async polling | Tracks video generation status and retrieves signed MP4 URL |
| `POST /v1/files` | `multipart/form-data` (`purpose="input"` before `file`) | Stages generated MP4s (SSRF-allowlisted) or user uploads (≤ 25 MB) |
| `GET /v1/files/{id}` | Async polling | Confirms staged file readiness |
| `POST /v1/sign/translations` | `iris.5.gaze \| iris.5.view \| iris.5.glance` | Runs blind ASL-to-English back-translation (supports parallel cross-check) |
| `GET /v1/sign/translations/{id}` | Async polling | Returns transcript text, timed segments, and confidence score |

### Internal Next.js Proxy Routes (`src/app/api/`)

- `GET /api/health` — Configuration status (`signSpeakConfigured`, `llmProvider`, `aslLexCount`)
- `POST /api/preflight-rewrite` — Pre-generation plain-English ASL rewrite grounded in ASL-LEX 2.0
- `POST /api/generations`, `GET /api/generations/[id]` — Generation proxy with sliding-window IP rate limit (`15` live runs / `10` min)
- `POST /api/verify/upload`, `POST /api/verify/upload-file`, `GET /api/verify/files/[id]` — Media staging and direct clip upload
- `POST /api/translations`, `GET /api/translations/[id]` — Single or dual-tier IRIS 5 back-translation proxy
- `POST /api/evaluate` — Semantic diff, ASL-LEX 2.0 RAG injection, Gemini 4 Hydrogen referee, and deterministic safety locks

---

## Real Sign-Speak Benchmark Summary

| Case | Models | Source English | IRIS 5 Read Back | Confidence | SignMirror Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Pharmacy v1 | `slg.3.md` → `glance / view / gaze` | *"Hello, I need help finding the pharmacy."* | *"Hello, I need help finding a doctor."* | **99.7%** | **Failed (55/100)** · High-Confidence Trap |
| Pharmacy v2 | `slg.3.md` → `glance / view / gaze` | *"Excuse me. Where can I buy medicine?"* | Exact match across all 3 tiers | **98.1%** | **Verified Pass (100/100)** |
| Airport Full | `slg.3.md` → `iris.5` | *"Boston-bound passengers on Flight 204: your departure gate is now B12."* | Dropped destination, flight, and gate | **99.9%** | **Failed (6/100)** · Safe Split Recommended |
| Airport Core | `slg.3.md` → `iris.5.gaze` | *"Attention. Your flight gate changed. Please check the screen."* | Exact `"flight gate"` match | **93.6%** | **Verified Pass (100/100)** + Pinned Facts |
| Allergy v1 | `slg.3.md` → `glance / view / gaze` | *"No peanuts in this room. Do not bring nuts."* | `"peanuts"` → `"secrets"` / omitted | High | **Failed** · Escalate to Human Interpreter |
| Meeting Time | `slg.3.md` → `iris.5.gaze` | *"The meeting starts at 3 PM. Please come to the library."* | *"The meeting starts at **2:00 p.m.** Please come to the library."* | **97.9%** | **Failed (45/100)** · High-Confidence Trap |
| Clinic Notice | `slg.3.md` → `iris.5.gaze` | *"Welcome. Please wait here. The doctor will see you soon."* | Exact meaning match | **75.1%** | **Verified Pass (98/100)** · Low conf, accurate |
| Rewrite → Verify | `Rewrite for ASL` → `slg.3.md` → `iris.5.gaze` | *"Please request assistance locating your prescription medication."* → *"Please request help to find your medicine."* | *"Please ask for help finding your medication."* | **99.5%** | **Verified Pass (99/100)** · Synonym-aware pass |

---

## Local Development

```bash
npm install
cp .env.example .env
# Add your SIGN_SPEAK_API_KEY (required) and optional GEMINI_API_KEY
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The four recorded benchmark examples under **Examples** run immediately from cached fixtures in `public/demos/`; custom notices and re-runs call Sign-Speak v1 live.

### Environment Variables

See [`.env.example`](.env.example):

- `SIGN_SPEAK_API_KEY` *(required)* — Server-only Sign-Speak v1 API key
- `GEMINI_API_KEY`, `GEMINI_API_KEY_BACKUP` *(optional)* — Primary & backup Gemini keys (falls back to built-in rule engine if unset)
- `GEMINI_MODEL` *(default: `gemini-4-hydrogen`)*, `GEMINI_FALLBACK_MODEL` *(default: `gemini-3.8-flash`)*, `GEMINI_THINKING_LEVEL` *(default: `LOW`)*
- `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL` *(optional)* — OpenAI-compatible fallback

### Tech Stack

- **Next.js 15** (App Router), **React 19**, **TypeScript**, **Tailwind CSS v4**, **Lucide React**
- **ASL-LEX 2.0** (CC BY 4.0) offline lexicon — rebuildable via `node scripts/build-asl-lex.mjs`
- **Google Gemini 4 Hydrogen** (`thinkingLevel: LOW`) with `gemini-3.8-flash` and deterministic rule-engine failover

---

## Accessibility & Ethics Boundary

AI-generated sign language can still introduce grammatical errors, awkward pacing, or critical noun drift even at high confidence. **SignMirror is a pre-publish QA aid and does not replace qualified Deaf translators or certified human ASL interpreters** for high-stakes medical, legal, allergy, or emergency communications.

## License & Attribution

- Application source built from scratch for the Sign-Speak IRIS 5 Hackathon (December 16–31, 2026).
- Lexicon data derived from **ASL-LEX 2.0**, licensed under **CC BY 4.0** (Caselli et al.).
