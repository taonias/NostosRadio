# Nostos Radio 100.6

The mobile app, backend and admin panel for [Nostos Radio 100.6](https://nostosradio.gr), Athens.

| Folder | What it is |
| --- | --- |
| [`mobile/`](mobile/README.md) | iOS and Android app: React Native with Expo SDK 58 and Expo Router. |
| [`backend/`](backend/README.md) | REST API and live chat: ASP.NET Core 10 Minimal APIs, EF Core, PostgreSQL 17, SignalR. |
| ['admin'] | Admin Panel |
| [`docs/`](docs/) | [Local development & debugging](docs/LOCAL_DEVELOPMENT.md), [delivery plan](docs/PLAN.md), and [App Store / Play Store deployment](docs/DEPLOYMENT.md). |
| `mockups/` | The 21 designed screens (PNG) and brand assets. |
| `email/` | Requirements-meeting e-mail. |

## Quick start

```bash
# 1. Backend + database (Docker)
cd backend
cp .env.example .env          # set JWT_SIGNING_KEY (32+ characters)
docker compose up -d --build  # Health Check: http://localhost:8080/health/ready, API on http://localhost:8080/scalar

# 2. App (needs a development build; Expo Go lacks some native modules)
cd ../mobile
npm install
for web debugging: 
npx expo start --web
http://localhost:8081/
for android dev:
echo EXPO_PUBLIC_API_URL=http://<your-LAN-IP>:8080 > .env.local
npx eas-cli@latest build --profile development --platform android   # or ios
npx expo start --dev-client

# 3. Admin
cd ../admin
npm install
npm run dev
http://localhost:5173/

# 4. review@nostosradio.gr - 123456
```

## Integrations

All integrations are configured in `backend/src/Nostos.Api/appsettings.json`, and each value can be overridden with environment variables. Nothing is hard-coded in the app.

| Integration | Config section | Default |
| --- | --- | --- |
| Live stream (Icecast) and now-playing metadata | `Integrations:Stream` | Set for the current Nostos stream. |
| WordPress sync (shows, episodes, events, competitions) | `Integrations:WordPress` | Set for nostosradio.gr. |
| SoundCloud on-demand audio | `Integrations:SoundCloud` | Disabled; add a client ID and secret. |
| Expo push notifications | `Integrations:ExpoPush` | Disabled; add an access token. |
| SMTP for e-mail sign-in codes | `Integrations:Smtp` | Disabled. |
| Sign in with Apple / Google | `Auth:Apple`, `Auth:Google` | Apple on; Google off. |
| Station details, legal links, feature flags, forced update | `Station`, `Features`, `App` | Filled in from nostosradio.gr. |

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for every setting and the store checklist.
