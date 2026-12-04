# AGENTS.md

## Cloud / Headless Development Instructions

Velora is an Expo / React Native (TypeScript) mobile & web app. Verification scripts in
`package.json`: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build:web`, and
`npm run test:e2e`. Environment setup is documented in `docs/DEPLOYMENT.md` / `.env.example`.

### Running in a headless cloud VM (web target)
- There is no iOS/Android simulator or physical device available in headless Linux VMs, so
  use the **web target**: `npx expo start --web --port 8081` (or `npm run web`).
- Web runtime deps (`react-dom`, `react-native-web`, `@expo/metro-runtime`) are installed
  via `npm install` / `npm ci`.
- After adding/removing a `*.web.tsx` platform override or changing platform-resolved
  files, restart Metro with `--clear` so the new platform extension is picked up.

### Web-only shims (do NOT remove; they are platform-guarded)
Some native-only modules are not available on web. To make the web target work without
changing native (iOS/Android) behavior:
- `App.tsx` guards `expo-notifications` calls behind `Platform.OS !== 'web'` and wraps the
  tree in `SafeAreaProvider`.
- `src/components/common/DatePickerField.web.tsx` is a web override (HTML5 `<input type="date">`)
  because `@react-native-community/datetimepicker` is not supported on web. Native keeps
  using `DatePickerField.tsx`. Both files must keep identical props.

### Backend / scanning (optional)
- The client talks only to Supabase via `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
  The app boots offline without a `.env.local` in guest mode.
- Core inventory (add/edit/list, expiry status) is fully local (`AsyncStorage`).
- Barcode/AI scan features require deployed Supabase Edge Functions + a `GEMINI_API_KEY`
  secret (see `docs/DEPLOYMENT.md`).
- Camera-based scan flows cannot be exercised on web (no camera); use **Manual entry** or
  the 1-click **Sample AI Review** / **Sample Barcode Prefill** buttons on the Scan screen.
