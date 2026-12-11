# Nostos Radio 100.6 — Delivery Plan

This plan turns the 21 approved mock screens (`mockups/png`) and the requirements pre-read (`email/`) into a
store-ready mobile app and a production backend.

## 1. Decisions

| Area | Decision | Why |
|---|---|---|
| Mobile framework | **Expo SDK 58 (React Native 0.88, TypeScript)** with Expo Router | Expo is the framework recommended by React Native; Expo Build/Submit (EAS) produces signed iOS and Android binaries in the cloud, so no Mac is needed locally. |
| Audio | **`expo-audio`** (first-party) | Background playback, live-stream mode, lock-screen / notification controls and metadata, seek and speed — maintained in lock-step with the SDK. |
| Data fetching | TanStack Query | Caching, retries, offline-friendly stale data, background refresh of "now playing". |
| Client state | Zustand (+ AsyncStorage persistence) | Small, typed stores for player, settings, downloads and auth. |
| Icons / fonts | `phosphor-react-native` (via `react-native-svg`); Roboto, Roboto Mono, Rubik Mono One | Matches the design system and nostosradio.gr. |
| Languages | Greek and English (device language, overridable in Settings) | Requirement SET-02 / cross-cutting localisation. |
| Backend | **ASP.NET Core 10 Web API** (minimal APIs), EF Core 10 + **PostgreSQL** (Npgsql) | LTS runtime, high performance, first-class Postgres support. |
| Auth | Sign in with Apple, Google, email one-time code → API-issued JWT + rotating refresh tokens | Store compliant (Apple requires Sign in with Apple when other social logins exist). Guests can listen without an account. |
| Push | Expo Push Service (APNs + FCM behind one API) | One integration for both stores; token stored per device. |
| Real-time chat | ASP.NET Core SignalR hub with moderation (profanity list, rate limit, report/block) | Built-in, no extra vendor. |
| Integrations | All in configuration (`Integrations:*`), every one can be switched off | Stream metadata (Icecast/Shoutcast), SoundCloud, WordPress (nostosradio.gr), Expo Push, SMTP, Apple/Google auth. |
| Hosting | Docker image for the API; any container host + managed PostgreSQL | Portable (Azure Container Apps, AWS App Runner, Fly.io, a VM...). |

## 2. Architecture

```mermaid
flowchart LR
  subgraph Devices
    iOS[iOS app] & Android[Android app]
  end
  iOS & Android -->|HTTPS JSON / SignalR| API[Nostos API\nASP.NET Core 10]
  iOS & Android -->|audio| Stream[(Live stream\nIcecast / HLS)]
  iOS & Android -->|audio| OnDemand[(On-demand audio\nSoundCloud / CDN)]
  API --> DB[(PostgreSQL)]
  API -->|now playing, listeners| Stream
  API -->|import episodes, resolve streams| SC[SoundCloud API]
  API -->|import interviews, takeovers, events| WP[nostosradio.gr WordPress REST]
  API -->|push| Expo[Expo Push → APNs / FCM]
  API -->|email codes| SMTP[SMTP]
```

## 3. Repository layout

```
NostosRadio/
├─ backend/               ASP.NET Core 10 API, EF Core migrations, tests, Dockerfile, docker-compose
├─ mobile/                Expo app (src/app = routes, src/* = components, api, stores, i18n, theme)
├─ docs/                  This plan, deployment guide
├─ mockups/               Design mock-ups (source of truth for UI)
└─ email/                 Requirements pre-read
```

## 4. Scope mapping (screens → implementation)

| # | Screen | Mobile route | Backend |
|---|---|---|---|
| 01 | Splash | native splash (logo on #1F2124) + boot loader | `GET /api/config` |
| 02 | Onboarding | `/onboarding` | `PUT /api/me/preferences` (signed-in) |
| 03 | Sign in | `/sign-in` | `POST /api/auth/apple|google|email/*`, refresh, logout |
| 04 | Home / Live | `/(tabs)` | `GET /api/live`, `/api/schedule`, `/api/me/history` |
| 05 | Live player | `/player` (modal) | `GET /api/live` (polled) |
| 06 | Schedule | `/(tabs)/schedule` | `GET /api/schedule?from&to`, reminders |
| 07 | Show detail | `/show/[slug]` | `GET /api/shows/{slug}`, episodes, follow |
| 08 | Episode player | `/player` (episode mode) | `GET /api/episodes/{id}`, `/stream`, progress |
| 09 | Discover | `/(tabs)/discover` | `GET /api/discover`, `/api/genres` |
| 10 | Search | `/search` | `GET /api/search` (Greek/Latin accent-insensitive) |
| 11 | Tracklist | `/tracklist/[episodeId]` (+ live) | `GET /api/episodes/{id}/tracks`, `/api/live/tracks` |
| 12 | Library | `/(tabs)/library` | follows, likes, playlists, history |
| 13 | Downloads | `/downloads` | on-device (`expo-file-system`) + `/stream` URL |
| 14 | Queue | `/queue` (sheet) | on-device |
| 15 | Sleep timer | `/sleep-timer` (sheet) | on-device (uses schedule end time) |
| 16 | Chat & requests | `/chat/[showId]` | SignalR `/hubs/chat`, `POST /api/shows/{id}/requests`, reports |
| 17 | Notifications | `/notifications` | inbox, preferences, device tokens |
| 18 | Profile | `/(tabs)/profile` | `GET/PATCH/DELETE /api/me`, competitions, events |
| 19 | Settings | `/settings` | preferences |
| 20 | Lock screen | `expo-audio` lock-screen controls | — |
| 21 | Edge states | `OfflineBanner`, `EmptyState`, `StreamErrorToast` | — |

**Not in this release (needs native extension targets, tracked for Phase 2):** iOS Live Activity / Dynamic Island,
home-screen widgets, CarPlay / Android Auto templates. Lock-screen and notification-shade media controls *are* included.

## 5. Delivery steps

1. **Backend foundation** — solution, domain model, EF Core migrations, configuration/options, health checks, OpenAPI.
2. **Public content APIs** — config, live/now playing, schedule, shows, episodes, tracklists, discover, search, competitions, events.
3. **Accounts** — Apple/Google/email sign-in, JWT + refresh, profile, follows, likes, playlists, progress, reminders, devices, account deletion.
4. **Integrations & jobs** — stream metadata poller, SoundCloud and WordPress importers, push dispatcher (live-now and reminders), SMTP, chat hub with moderation, admin API, seed data.
5. **Mobile foundation** — Expo Router, theme tokens, fonts, i18n (EL/EN), API client, stores, network status.
6. **Audio engine** — single player for live and on-demand, lock-screen controls, reconnect, sleep timer, queue, downloads.
7. **Screens** — all 21 screens from the mock-ups, plus edge states.
8. **Release readiness** — icons/splash from the logo, `app.config.ts`, `eas.json`, store metadata, privacy and permissions.
9. **Verification** — backend builds, tests and runs against PostgreSQL in Docker; mobile type-checks and bundles for iOS and Android.
10. **Store submission** — see `docs/DEPLOYMENT.md`.

## 6. Risks and open items

| Risk | Mitigation |
|---|---|
| Live stream URL / format not yet confirmed | `Integrations:Stream` in config; supports Icecast/Shoutcast status JSON or no metadata. |
| On-demand rights (streaming, downloads) | Downloads can be disabled per show and globally (`Features:Downloads`). |
| SoundCloud API access requires an approved app | Importer is off by default; episodes can also be added via the admin API with direct audio URLs. |
| Chat moderation effort | Chat disabled by default (`Features:Chat`); profanity filter, rate limits, report and block built in. |
| Store review: background audio, account deletion, Sign in with Apple, privacy labels | Implemented in-app; checklist in `docs/DEPLOYMENT.md`. |
| White text on #ED2227 is 4.3:1 | Bold text on red buttons; token `accentStrong` can be darkened in one place. |
