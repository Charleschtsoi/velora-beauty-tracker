# Velora — System Architecture

Velora is an Expo / React Native (TypeScript) mobile & web application for tracking beauty product expiration dates with an **honest, human-in-the-loop AI intake workflow**.

Instead of silently saving model guesses, Velora treats barcode lookups and Gemini Vision extraction as **pre-fill suggestions with explicit confidence scores** that the user reviews and corrects before saving.

---

## High-Level System Diagram

```mermaid
flowchart LR
    C[Mobile & Web Client<br/>Expo SDK 54 · React Native · TypeScript]

    subgraph Local [Offline-First Guest Storage]
        AS[(AsyncStorage<br/>Guest Products & Settings)]
        LN[expo-notifications<br/>Local Expiry Reminders]
    end

    subgraph Supabase [Supabase Backend]
        AUTH[Supabase Auth<br/>Google / Apple OAuth]
        DB[(Postgres + RLS<br/>products · demo_products · product_cache)]
        EF_BARCODE[Edge Function: lookup-product<br/>Rate Limit · Barcode Regex · Timeout]
        EF_AI[Edge Function: analyze-product-image<br/>Rate Limit · Magic Bytes · Prompt Guard]
    end

    subgraph External [External Services]
        OFF[Open Food Facts API]
        GEM[Gemini Vision API<br/>x-goog-api-key header]
    end

    C <--> AS
    C --> LN
    C <--> AUTH
    C <-->|JWT + RLS| DB
    C -->|Barcode| EF_BARCODE
    C -->|Label Photo + Known Fields| EF_AI
    EF_BARCODE <-->|7-Day Cache| DB
    EF_BARCODE -->|Cache Miss| OFF
    EF_AI -->|Server-Side Secret| GEM
```

---

## Architectural Decisions & Trade-offs

### 1. Server-Side Edge Function Proxy (Zero AI Secrets in Client)
- **Why:** In Expo / React Native apps, any `EXPO_PUBLIC_*` variable is compiled into the JS bundle and can be extracted from an IPA/APK or web bundle.
- **How:** All Gemini Vision calls (`analyze-product-image`, `resolve-demo-product`) and barcode lookups (`lookup-product`) route through Supabase Edge Functions (`supabase/functions/`).
- **Security hardening (`supabase/functions/_shared/security.ts` & `gemini.ts`):**
  - `GEMINI_API_KEY` is stored solely as a Supabase server secret and sent to Google via the `x-goog-api-key` HTTP header (never in URL query strings).
  - Uploaded base64 images are validated for size (`≤ 4 MB`) and **magic bytes** (`JPEG`, `PNG`, `WEBP`) before forwarding to Gemini, with exact detected MIME type passthrough.
  - `knownFields` passed into LLM prompts are allowlisted to the 7 expected keys, stripped of control characters, and truncated to 300 characters to mitigate prompt injection and payload abuse.
  - Barcodes are validated against `/^[A-Za-z0-9-]{5,32}$/`.
  - Per-IP sliding-window rate limiting returns `429 Too Many Requests` + `Retry-After` (20 req/min on Gemini endpoints; 60 req/min on barcode lookups).
  - Upstream fetches enforce strict timeouts via `AbortSignal.timeout` (`20s` Gemini, `8s` Open Food Facts).

### 2. Hybrid Barcode → AI Label Extraction → Human Review
- **Step 1 (Barcode):** Fast, deterministic lookup (`lookup-product`) checks the curated catalog, then the 7-day Postgres `product_cache`, then Open Food Facts.
- **Step 2 (AI Photo):** When a barcode isn't found or lacks an expiration date, `analyze-product-image` sends the label photo plus already-known fields to Gemini Vision, requesting strict JSON with per-field `{ value, confidence }`.
- **Step 3 (Honest Review UI):** `AddProductScreen` applies prefills once (protecting manual edits), groups confidence into `high` (≥ 0.8), `medium` (0.6–0.79), `low` (< 0.6), or `unknown` (`null`), highlights uncertain fields with amber borders, and requires valid **Product Name** and **Expiration Date** before save.
- **Error Sanitization:** `src/utils/userFacingErrors.ts` strips raw HTTP statuses, JSON error blobs, and JWT/API-key noise so toasts always stay short and actionable.

### 3. Offline-First Guest Mode + Optional Cloud Sync with RLS
- **Guest Mode (default):** Products live locally in `AsyncStorage` (`src/services/productService.ts`), so the app works completely offline with zero account friction.
- **Signed-In Mode:** Users can optionally sign in via Google or Apple (Supabase Auth). On first sign-in, `migrateLocalProductsToCloud()` uploads local guest items into Postgres `products`.
- **Row Level Security (`supabase/migrations/`):**
  - `products`: strict per-user `auth.uid() = user_id` policies on `SELECT`, `INSERT`, `UPDATE`, `DELETE`.
  - `product_cache`: RLS enabled with no client policies — only Edge Functions (`service_role`) can read/write.
  - `demo_products`: RLS enabled with read-only public `SELECT` for `enabled = true` rows; writes restricted to `service_role`.

### 4. Cross-Platform Mobile + Web Shims
To let reviewers and CI exercise the app in any browser without changing native iOS/Android behavior:
- `App.tsx` wraps the tree in `SafeAreaProvider` and guards `expo-notifications` calls behind `Platform.OS !== 'web'`.
- `src/components/common/DatePickerField.web.tsx` provides an HTML5 `<input type="date">` override matching `DatePickerField.tsx`'s exact prop contract (native keeps `@react-native-community/datetimepicker`).
- `src/components/scan/ScanPermissionFallback.tsx` provides 1-click offline sample review buttons (mixed-confidence AI fixture & high-confidence barcode fixture) when no camera is available.

---

## Folder Structure

```text
src/
  components/
    common/           # Reusable UI primitives + DatePickerField.web.tsx shim
    notifications/    # Reminder list cards
    products/         # ProductCard, ExpirationIndicator, ReviewSummaryBanner
    scan/             # ScanCameraHint, ScanPermissionFallback, PresenterPickerModal
  config/             # demoMode, demoProducts, supabaseConfig
  context/            # AuthContext, ProductContext
  copy/               # Centralized camera & showcase copy
  hooks/              # useProducts, useNotifications
  navigation/         # AppNavigator (stack) + TabNavigator (bottom tabs)
  screens/            # Home, Scan, AddProduct, ProductDetail, Inventory, Notifications, Settings, Categories
  services/           # aiService, upcService, productService, authService, localNotificationService, demoScanResolver
  theme/              # Colors, typography, spacing tokens
  types/              # Domain TypeScript types & enums
  utils/              # Pure tested logic (validation, confidence, dates, error copy, category/scan helpers)

supabase/
  functions/
    _shared/          # security.ts (magic bytes, rate limits, validation) + gemini.ts + unit tests
    analyze-product-image/
    lookup-product/
    resolve-demo-product/
  migrations/         # SQL schema & Row Level Security policies

e2e/                  # Playwright end-to-end web tests
docs/                 # Architecture, deployment, demo walkthrough, screenshots
```
