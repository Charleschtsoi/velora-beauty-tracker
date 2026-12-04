# Velora

[![CI](https://github.com/Charleschtsoi/velora-beauty-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/Charleschtsoi/velora-beauty-tracker/actions/workflows/ci.yml)
![Expo SDK 54](https://img.shields.io/badge/Expo-SDK_54-000020?logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native-0.81-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Edge_Functions_+_RLS-3FCF8E?logo=supabase&logoColor=black)
![Playwright](https://img.shields.io/badge/Playwright-E2E-2EAD33?logo=playwright&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)

**Beauty shelf tracker with honest, human-in-the-loop AI intake.**  
Scan a barcode or label photo → review suggested fields with explicit confidence bands → save → receive expiry reminders.

Built with **React Native + Expo SDK 54 (TypeScript)** and **Supabase Edge Functions**. Designed as an engineering case study for safe AI-assisted mobile workflows — showing uncertainty clearly instead of silently saving model guesses.

> **Scope note:** Velora tracks cosmetic shelf dates and expiry reminders. It does **not** provide medical or dermatological advice, and makes no fabricated production user metrics claims.

---

## Product Preview

<p align="center">
  <img src="docs/screenshots/01-home.png" alt="Velora home — shelf care overview" width="260" />
  &nbsp;
  <img src="docs/screenshots/02-add-review.png" alt="Add Product — AI review with confidence labels" width="260" />
  &nbsp;
  <img src="docs/screenshots/03-product-detail.png" alt="Product detail — SAFE status and expiry" width="260" />
</p>

<p align="center"><sub>
<strong>Home</strong> · shelf status at a glance &nbsp;|&nbsp;
<strong>Review</strong> · AI suggestions with confidence &nbsp;|&nbsp;
<strong>Detail</strong> · saved item + expiry countdown
</sub></p>

---

## Architecture Overview

```mermaid
flowchart LR
    C[Mobile & Web Client<br/>Expo SDK 54 · TypeScript] -->|Guest Offline| AS[(AsyncStorage)]
    C -->|Reminders| LN[expo-notifications]
    C -->|Optional Cloud Sync| DB[(Supabase Postgres + RLS)]
    C -->|Barcode| EF1[Edge: lookup-product<br/>Rate Limit + Regex + Cache]
    C -->|Label Photo + Hints| EF2[Edge: analyze-product-image<br/>Rate Limit + Magic Bytes + Guard]
    EF1 <-->|7-Day Cache| DB
    EF1 -->|Cache Miss| OFF[Open Food Facts API]
    EF2 -->|x-goog-api-key header| GEM[Gemini Vision API]
```

### Engineering Highlights
- **Zero AI keys in client:** `GEMINI_API_KEY` stays server-side in Supabase Edge Functions and is transmitted via the `x-goog-api-key` HTTP header (never in URL query params).
- **Hardened Edge Functions (`supabase/functions/_shared/`):** Magic-byte image verification (`JPEG`/`PNG`/`WEBP`, `≤ 4 MB`), `knownFields` allowlist + length capping against prompt injection, barcode regex validation, per-IP sliding-window rate limits, and `AbortSignal.timeout` on upstream calls.
- **Row Level Security (`supabase/migrations/`):** Per-user RLS on `products`, service-role-only access on `product_cache`, and read-only public access on enabled `demo_products`.
- **Honest AI Review UX:** Confidence banding (`High` / `Medium` / `Low` / `Unknown`), amber highlight on uncertain fields, one-time prefill application so manual edits are never clobbered, and sanitized user-facing errors.
- **Offline-First + Web Target:** Works locally via `AsyncStorage` without any backend setup, plus web platform shims (`DatePickerField.web.tsx`, notification guards) for instant browser demos and Playwright E2E testing.

Read the full deep dives in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

---

## Try the 1-Click Sample Demo (No Camera or API Key Needed)

1. Install and launch the web target:
   ```bash
   npm install
   npm run web
   ```
2. Open the local URL printed by Expo (default `http://localhost:8081`) and click through the Welcome screen.
3. Tap **Scan product** → on the camera fallback screen, click either:
   - **Try Sample AI Review (mixed confidence)** — demonstrates amber uncertain fields, missing expiry callout, and form validation.
   - **Try Sample Barcode Prefill (high confidence)** — demonstrates calm confirmation review.
4. Fill in an expiration date and tap **Save Product** to inspect the saved **SAFE** item detail and persistent inventory.

Both sample buttons use deterministic local fixtures (`src/utils/addProductFixtures.ts`), clearly labeled as offline fixtures rather than live Gemini calls.

---

## Tech Stack

- **Mobile & Web:** React Native 0.81, Expo SDK 54, TypeScript (strict), React Navigation 7, NativeWind
- **Storage & Backend:** AsyncStorage (offline guest), Supabase Auth, Postgres with Row Level Security, Supabase Edge Functions (Deno)
- **AI & Catalog:** Gemini Vision (`gemini-2.0-flash-lite` server-side), Open Food Facts API with 7-day Postgres cache
- **Quality & CI:** TypeScript `tsc --noEmit`, ESLint (`eslint-config-expo`), Node test runner (`tsx --test`), Playwright E2E, GitHub Actions CI

---

## Quick Start & Commands

**Requirements:** Node.js 20.19+ (or Node 22 LTS) and npm.

```bash
git clone https://github.com/Charleschtsoi/velora-beauty-tracker.git
cd velora-beauty-tracker
npm install
cp .env.example .env.local   # Optional: app runs offline in guest mode without secrets
```

| Command | Description |
|---------|-------------|
| `npm run web` | Start Expo web dev server (best for browser preview) |
| `npm start` | Start Expo Metro bundler (Expo Go / simulator) |
| `npm run ios` / `npm run android` | Launch iOS simulator or Android emulator |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm run lint` | Run ESLint across `src/` and `App.tsx` |
| `npm test` | Run all unit tests (validation, confidence, dates, errors, resolver, edge security) |
| `npm run build:web` | Build static Expo web production bundle (`dist/`) |
| `npm run test:e2e` | Run Playwright end-to-end web workflow tests |

---

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — system design, security guardrails, RLS, and folder map
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — environment setup, Supabase migrations, Edge Function deployment, smoke tests
- [`docs/WORKSHOP_DEMO.md`](docs/WORKSHOP_DEMO.md) — reproducible demo walkthrough and factual limitations
- [`docs/PORTFOLIO_SUMMARY.md`](docs/PORTFOLIO_SUMMARY.md) — concise case-study summary

---

## License

[MIT](LICENSE)
