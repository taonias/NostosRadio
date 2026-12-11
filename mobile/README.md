# Nostos 100.6 — mobile app

React Native app built with Expo SDK 58, Expo Router, TypeScript, TanStack Query, zustand, expo-audio and SignalR.

```
src/
  app/          Routes (Expo Router). (tabs)/ = Live, Schedule, Discover, Library, Profile
  api/          Typed API client (token refresh), React Query hooks, DTO types
  audio/        Playback engine: live + on-demand, background/lock screen, queue, sleep timer
  components/   UI kit (brand theme), rows, mini player, sheets, empty/offline/error states
  i18n/         Greek and English dictionaries
  services/     Push notifications, sign-in, chat
  stores/       Auth (SecureStore), settings, downloads (offline files), toasts
  theme/        Colours, type and spacing from nostosradio.gr
scripts/generate_assets.py   App icon, adaptive icon, splash and notification icon from the logo
```

## Develop

Background audio, Sign in with Apple and push notifications need a **development build**. Expo Go can't run them.

```bash
npm install
cp .env.example .env.local      # set EXPO_PUBLIC_API_URL to http://<LAN-IP>:5080 or :8080
npm run build:dev               # once per native change (EAS), then install it on the device
npm start                       # Metro with the dev client
```

Without EAS you can use `npm run android` or `npm run ios`, which need Android Studio or Xcode on macOS.

## Checks

```bash
npm run typecheck
npm run lint
npm run doctor
npx expo export --platform android   # confirms the production bundle builds
```

## Release

```bash
npm run build:production
npm run submit:ios
npm run submit:android
```

See [docs/DEPLOYMENT.md](../docs/DEPLOYMENT.md) for credentials, store listings, privacy forms and the launch checklist.

## Configuration

| Where | What |
| --- | --- |
| `eas.json` → `env` | `EXPO_PUBLIC_API_URL` for each build profile. |
| EAS environment variables | `EAS_PROJECT_ID`, `EAS_OWNER`, `GOOGLE_SERVICES_JSON`, `EXPO_PUBLIC_GOOGLE_*_CLIENT_ID`. |
| `app.config.ts` | Bundle ID `gr.nostosradio.app`, version, permissions, plugins. |
| Backend `/api/config` | Station info, legal URLs, stream URLs, feature flags, minimum app version. Changes take effect without an app release. |
