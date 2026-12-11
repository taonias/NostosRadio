# Deploying Nostos Radio 100.6

This guide takes the project from source to the App Store and Google Play. It has three parts:

1. Host the backend API and PostgreSQL database.
2. Build the mobile app with Expo Application Services (EAS).
3. Submit to App Store Connect and Google Play Console.

Do them in that order, because store review needs a live API.

---

## 1. Backend (ASP.NET Core 10 + PostgreSQL 17)

### 1.1 Choose a host

The API ships as a Docker image (`backend/src/Nostos.Api/Dockerfile`). It needs:

| Need | Notes |
| --- | --- |
| A container host | Azure Container Apps, AWS App Runner / ECS, Fly.io, Render, or a VM running Docker Compose. |
| PostgreSQL 17 | Use a managed service: Azure Database for PostgreSQL Flexible Server, AWS RDS, Neon or Supabase. |
| HTTPS on a public hostname | For example `https://api.nostosradio.gr`. iOS blocks plain-HTTP requests in release builds. |
| WebSockets | Needed by live chat (SignalR at `/hubs/chat`). All the hosts above support them. |
| One instance, or sticky sessions | The chat hub keeps connections in memory. To scale out, add a SignalR backplane such as Azure SignalR Service or Redis. |

### 1.2 Configure

Every setting in `backend/src/Nostos.Api/appsettings.json` can be overridden with an environment variable, using `__` as the separator (for example `Integrations__SoundCloud__ClientId`). Store secrets in your host's secret store, never in git.

**Required**

| Variable | Value |
| --- | --- |
| `ConnectionStrings__Postgres` | `Host=…;Port=5432;Database=nostos;Username=…;Password=…;SSL Mode=Require` |
| `Auth__Jwt__SigningKey` | 32 or more random characters, e.g. `openssl rand -base64 48`. Rotating it signs everyone out. |
| `Cors__AllowedOrigins__0` | Only needed if a web admin will call the API. The mobile apps don't need CORS. |

**Recommended for store release**

| Variable | Purpose |
| --- | --- |
| `Integrations__SoundCloud__Enabled` / `ClientId` / `ClientSecret` | On-demand audio. The WordPress sync finds the SoundCloud track embedded on each episode page, and the API resolves it to a playable stream with these credentials. Until they're set, those episodes show "audio not available yet". |
| `Integrations__SoundCloud__Sources__0__Kind` / `Id` / `ShowSlug` | Optional: import a whole SoundCloud account (`User`) or `Playlist` as a show. |
| `Integrations__ExpoPush__Enabled=true` and `Integrations__ExpoPush__AccessToken` | Push notifications. The token comes from expo.dev → Account settings → Access tokens. |
| `Integrations__Smtp__*` | Sends e-mail sign-in codes. Without it, e-mail sign-in only works for review accounts in production (Development writes codes to the log). |
| `Auth__Apple__Audiences__0` | The iOS bundle ID (`gr.nostosradio.app`). |
| `Auth__Google__Enabled` / `Auth__Google__ClientIds__0` | Google sign-in. Use the **web** OAuth client ID that the app also uses. |
| `Auth__EmailCode__ReviewAccounts__0__Email` / `__Code` | A fixed login for App Review, e.g. `review@nostosradio.gr` with a 6-digit code. |
| `Auth__AdminEmails__0` | Accounts that receive the Admin role when they sign in. |
| `Station__TermsUrl` | **Missing today.** nostosradio.gr has no Terms page yet; publish one and set this. |
| `App__MinimumVersionIos` / `App__MinimumVersionAndroid` / `App__AppStoreUrl` / `App__PlayStoreUrl` | Forces an update screen on old app versions. Fill in the store URLs after the first release. |
| `Seed__DemoContent=false` | Keep demo picks and collections out of production. |
| `Api__EnableDocs=false` | Hides the OpenAPI/Scalar docs in production. |

The stream (`Integrations__Stream__*`) and WordPress sync (`Integrations__WordPress__*`) are already set up for nostosradio.gr and the current Icecast server.

### 1.3 Run

```bash
cd backend
docker build -f src/Nostos.Api/Dockerfile -t nostos-api .
docker run -p 8080:8080 --env-file .env nostos-api
```

At startup the API applies EF Core migrations (`Database__MigrateOnStartup=true`) and seeds the schedule and shows. The seed is a snapshot of nostosradio.gr taken in late 2026, so review it in the admin API before launch. Friday's "11:00 πμ" slot was read as 23:00.

Health checks:

- `GET /health/live`: the process is up.
- `GET /health/ready`: the database is reachable.

Point your host's probes at these.

### 1.4 Content admin

There is no web admin UI in v1. Admin accounts (see `Auth__AdminEmails`) use the REST API under `/api/admin`:

- **CRUD resources:** shows, hosts, tags, schedule slots and overrides, episodes, collections, picks, competitions, events.
- **Actions:** competition draws, broadcast push, manual sync triggers.
- **Moderation:** chat reports, hiding messages, bans, track requests.

To browse it, enable `Api__EnableDocs` on a staging instance and open `/scalar`.

---

## 2. Mobile app (Expo SDK 58, EAS Build)

### 2.1 One-time setup

```bash
cd mobile
npm install
npx eas-cli@latest login
npx eas-cli@latest init          # creates the EAS project and prints its ID
```

Put the project ID and owner in EAS environment variables. Do this for the `production`, `preview` and `development` environments, either on expo.dev or from the CLI:

```bash
npx eas-cli@latest env:create --name EAS_PROJECT_ID --value <id> --environment production --visibility plaintext
npx eas-cli@latest env:create --name EAS_OWNER --value <account> --environment production --visibility plaintext
```

Then update these placeholders:

| File | Placeholder | Value |
| --- | --- | --- |
| `eas.json` → `build.base.env.EXPO_PUBLIC_API_URL` | `https://api.nostosradio.gr` | Your production API URL. |
| `eas.json` → `build.preview.env.EXPO_PUBLIC_API_URL` | `https://staging-api.nostosradio.gr` | Staging URL, or the same as production. |
| `eas.json` → `build.development.env.EXPO_PUBLIC_API_URL` | `http://192.168.1.10:5080` | Your computer's LAN IP, for dev builds. |
| `eas.json` → `submit.production.ios.ascAppId` | `REPLACE_WITH_APP_STORE_CONNECT_APP_ID` | Numeric Apple ID of the app in App Store Connect. |
| `eas.json` → `submit.production.ios.appleTeamId` | `REPLACE_WITH_APPLE_TEAM_ID` | 10-character team ID. |
| `mobile/secrets/play-service-account.json` | (file) | Google Play service-account key (git-ignored). |

### 2.2 Icons and splash

`npm run assets` regenerates every icon from `mockups/assets/logo.png`. The current logo is only 495 px, which looks soft at 1024 px.

1. Replace `logo.png` with a 1024 px or larger transparent PNG (vector export preferred).
2. Re-run `npm run assets`.

### 2.3 Push notifications

- **iOS:** EAS creates the APNs key automatically the first time you run `eas build` or `eas credentials`.
- **Android (FCM v1):**
  1. Create a Firebase project and add an Android app with package `gr.nostosradio.app`.
  2. Download `google-services.json` and upload it as an EAS *file* environment variable named `GOOGLE_SERVICES_JSON`.
  3. Upload the FCM v1 service-account key under expo.dev → Project → Credentials → Android → FCM V1.

### 2.4 Optional: Google sign-in

1. Create OAuth clients in Google Cloud: Web, iOS (bundle `gr.nostosradio.app`) and Android (package plus the SHA-1 from `eas credentials`).
2. Set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` and `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` as EAS environment variables.
3. On the backend, set `Auth__Google__Enabled=true` with the web client ID.

The Google button stays hidden until these are set.

### 2.5 Build

```bash
npm run build:preview        # internal test builds (APK + ad-hoc iOS)
npm run build:production     # store builds (AAB + IPA), build numbers auto-increment
```

For a development client with the dev menu, run `npm run build:dev` and then `npx expo start --dev-client`.

### 2.6 Over-the-air updates

JavaScript-only fixes can ship without store review:

```bash
npx eas-cli@latest update --channel production --message "Fix …"
```

`runtimeVersion` follows the app version. Any native change (new module, plugin or permission) needs a new store build with a bumped `version` in `app.config.ts`.

---

## 3. Store submission

### 3.1 App Store Connect (iOS)

1. In Certificates, Identifiers & Profiles, create the App ID `gr.nostosradio.app`. Enable **Sign in with Apple** and **Push Notifications**.
2. In App Store Connect, create the app with bundle `gr.nostosradio.app`, primary language Greek, category **Music**.
3. Run `npm run submit:ios`. It uploads the latest production build to TestFlight.
4. Fill in the listing:
   - Screenshots: 6.9" and 6.5" iPhone. The PNGs in `mockups/` are a starting point.
   - Description, keywords, support URL `https://nostosradio.gr/contact/`, privacy policy URL.
5. Complete **App Privacy** (nutrition labels):
   - Data linked to the user:
     - Contact info: e-mail address.
     - Identifiers: user ID, device push token.
     - User content: chat messages, track requests, competition answers.
     - Usage data: listening history.
   - Tracking: **no**. No third-party analytics or ads are included.
6. Add review notes:
   - Demo login: e-mail `review@nostosradio.gr` with the fixed code from `Auth__EmailCode__ReviewAccounts`.
   - Background audio: the app streams the live FM station and on-demand shows, and needs to keep playing while locked.
   - Account deletion: Profile → Settings → Delete account.

### 3.2 Google Play Console (Android)

1. Create the app (package `gr.nostosradio.app`, free, category Music & Audio).
2. Create a service account with Release Manager access. Save its JSON key as `mobile/secrets/play-service-account.json`.
3. Upload the first AAB manually (Play requires one manual upload), or run `npm run submit:android`. Releases go to the **internal** track as a draft.
4. Complete the **Data safety** form with the same data as the iOS privacy labels:
   - Data is encrypted in transit.
   - Users can request deletion, both in the app and via `/api/me` DELETE.
5. Declarations:
   - Foreground service for media playback: the app plays audio the user started.
   - Notification permission: used for show alerts.
   - Ads: none.
   - Target audience: 13+ (chat is user-generated content and is moderated).
6. Provide the demo login under **App access**.

### 3.3 Pre-launch checklist

- [ ] Production API reachable over HTTPS; `/health/ready` is healthy.
- [ ] `Seed__DemoContent=false`; schedule reviewed against the on-air grid.
- [ ] SoundCloud credentials set; at least one episode plays end-to-end.
- [ ] Expo push token configured; test broadcast received on both platforms.
- [ ] SMTP configured; e-mail code arrives.
- [ ] Review account works; Sign in with Apple works on a real device.
- [ ] Terms URL published and set in `Station__TermsUrl`.
- [ ] High-resolution logo in place; icons regenerated.
- [ ] `eas.json` placeholders and `EAS_PROJECT_ID` replaced.
- [ ] After the first release: set `App__AppStoreUrl` and `App__PlayStoreUrl`.
