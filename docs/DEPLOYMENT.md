# Velora — Setup & Deployment Guide

Velora runs completely offline in guest mode (AsyncStorage) with zero secrets required. Connecting Supabase unlocks cloud sync (Google/Apple Auth + Postgres RLS), server-side barcode caching, and Gemini Vision label extraction.

---

## 1. Client Environment Variables

Copy `.env.example` to `.env.local` (never commit `.env.local`):

```bash
cp .env.example .env.local
```

```env
EXPO_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<your-supabase-anon-key>
```

> **Security note:** Never place `GEMINI_API_KEY`, OpenAI keys, or `SUPABASE_SERVICE_ROLE_KEY` in client `.env*` files. All AI and privileged DB access runs inside Supabase Edge Functions.

---

## 2. Supabase Backend Setup (Optional for Cloud Sync & Live AI)

### Prerequisites
- [Supabase CLI](https://supabase.com/docs/guides/cli) (`npm i -g supabase`)
- A Supabase project and a Google Gemini API key

### Configure server-side secrets
```bash
supabase login
supabase link --project-ref <your-project-ref>

supabase secrets set GEMINI_API_KEY=<your-gemini-api-key>
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>
```

### Apply database migrations (tables + Row Level Security)
```bash
supabase db push
```

This creates and hardens:
- `products` (per-user RLS via `auth.uid() = user_id`)
- `product_cache` (RLS enabled; Edge Function `service_role` only)
- `demo_products` (RLS enabled; public read-only for `enabled = true`)

### Deploy Edge Functions
```bash
supabase functions deploy analyze-product-image
supabase functions deploy lookup-product
supabase functions deploy resolve-demo-product
```

### Optional Social Auth (Google & Apple)
In **Supabase Dashboard → Authentication → Providers**:
- **Google:** Add Web OAuth Client ID/Secret and redirect URLs (`velora://auth/callback`, plus your Expo Go callback if testing in Expo Go).
- **Apple:** Enable Sign in with Apple on bundle ID `com.velorascanner.app` and add Services ID credentials.

---

## 3. Running Locally

```bash
npm install

# Web (recommended for quick browser review or headless environments)
npm run web

# Native simulators / Expo Go
npm start
npm run ios
npm run android
```

---

## 4. Verification & Builds

```bash
npm run typecheck    # Strict TypeScript check (tsc --noEmit)
npm run lint         # Expo ESLint check
npm test             # Unit tests (validation, confidence, dates, errors, resolver, edge security)
npm run build:web    # Expo static web bundle export (dist/)
npm run test:e2e     # Playwright end-to-end web workflow test
```

### Mobile builds (EAS)
Profiles are configured in `eas.json`:

```bash
npx eas build --platform ios --profile preview
npx eas build --platform android --profile preview
```

---

## 5. Smoke Test Checklist

1. **Web export builds cleanly:** `npm run build:web` exits 0 and emits `dist/`.
2. **Offline sample review:** Open `/`, finish Welcome, tap **Scan product**, tap **Try Sample AI Review (mixed confidence)**, confirm review banner & amber uncertain badge appear, attempt save without expiration date (validation triggers), fill expiration date, save, verify **SAFE** badge on Product Detail.
3. **Edge Function live check (if deployed):**
   ```bash
   curl -X POST "https://<your-project-ref>.supabase.co/functions/v1/lookup-product" \
     -H "Authorization: Bearer <your-anon-key>" \
     -H "Content-Type: application/json" \
     -d '{"barcode":"4547315859696"}'
   ```
