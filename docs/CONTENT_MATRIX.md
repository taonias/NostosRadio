# Nostos Radio — Content Retrieval & Operations Matrix

This document explains how every piece of content in Nostos Radio is created, updated, synced, and delivered to the mobile/web app.

## Flag Legend

| Flag | Meaning |
| --- | --- |
| **`automatic`** | Retrieved, computed, or synced automatically by a background worker, real-time connection, or live request without human intervention. |
| **`manual`** | Entered, modified, or triggered only by an admin (via `/api/admin`), a user (via the app), or configuration/deployment. |
| **`mixed`** | Combines automatic background sync/seeding with manual admin API or user overrides/edits. |

---

## 1. Content Retrieval Matrix

| Content / Feature | Flag | Source / Origin | Backend Retrieval & Refresh | App Retrieval & Refresh |
| --- | --- | --- | --- | --- |
| **App Configuration** (`/api/config`) | `manual` | `appsettings.json` + `.env` / environment variables | Read from ASP.NET Core configuration (`IOptionsSnapshot`) on every request. Changes require config/env update (and restart for container env vars). | `GET /api/config` (`staleTime: 5 min`). |
| **Live Audio Stream** | `automatic` | Icecast server (`Integrations:Stream:LiveStreamUrl`) | API only supplies the stream URLs in `/api/config` and `/api/live`. | App plays audio directly from the Icecast URL (`expo-audio`). |
| **Now Playing & Listener Count** | `automatic` | Icecast metadata (`Integrations:Stream:MetadataUrl`) | `StreamMetadataWorker` polls Icecast every `PollSeconds` (default **15 s**, min 5 s) and caches the latest snapshot in memory (`NowPlayingState`). | `GET /api/live` polled every `livePollMs`. |
| **Live Track History** (`/api/live/tracks`) | `automatic` | Icecast metadata changes | Whenever `StreamMetadataWorker` detects a new track, it writes a row to `LivePlays` in PostgreSQL. | Included in `GET /api/live` (last 10) and `GET /api/live/tracks` (up to 200). |
| **Weekly Schedule Slots** | `manual` | PostgreSQL `ScheduleSlots` (initially seeded once by `Seeder`) | No background sync. Managed via `/api/admin/schedule/slots`. `ScheduleService` expands slots into dates on every request (no server cache). | `GET /api/schedule` (`staleTime: 60 s`) + pull-to-refresh. |
| **Schedule Overrides** (specials & cancellations) | `manual` | PostgreSQL `ScheduleOverrides` | No background sync. Managed via `/api/admin/schedule/overrides`. Applied on every `ScheduleService` calculation. | `GET /api/schedule` (`staleTime: 60 s`) + pull-to-refresh. |
| **Shows** | `mixed` | WordPress (`producers` post type), SoundCloud sources, `Seeder`, and `/api/admin/shows` | `WordPressSyncWorker` runs every **30 min** (min 5 min) and creates/updates shows. `SoundCloudSyncWorker` creates missing shows when enabled. Admins can create/edit/delete via `/api/admin/shows`. | `GET /api/shows`, `GET /api/shows/{slug}` (`staleTime: 30 s`) + pull-to-refresh. |
| **Episodes (On-Demand, Podcasts, Mixtapes)** | `mixed` | WordPress (`on-demand`, `podcasts`, `mixtapes`), SoundCloud (optional), `Seeder` (demo only), `/api/admin/episodes` | `WordPressSyncWorker` runs every **30 min** (up to 60 newest posts per source) and scrapes pages for SoundCloud/direct audio when `ExtractAudioFromPage=true`. `SoundCloudSyncWorker` (off by default) runs every **60 min** (min 10 min) and adds new tracks only. Admins can CRUD via `/api/admin/episodes`. | `GET /api/episodes`, `GET /api/shows/{slug}/episodes`, `GET /api/episodes/{id}` (`staleTime: 30 s`) + pull-to-refresh. |
| **Episode Playable Audio URL** | `mixed` | Direct `AudioUrl` on episode, or SoundCloud API | `EpisodeStreamResolver` returns `AudioUrl` immediately if present; otherwise resolves `SoundCloudTrackId` on-demand via SoundCloud API (returns 503 if SoundCloud is not configured). | `GET /api/episodes/{id}/stream` called when user taps play (unless downloaded locally). |
| **Episode Tracklists** | `manual` | PostgreSQL `Tracks` | Not imported from WordPress or SoundCloud. Managed via `/api/admin/episodes` (`tracks` array). | Returned inside `GET /api/episodes/{id}`. |
| **Hosts / Presenters** | `manual` | PostgreSQL `Presenters` (seeded by `Seeder`) | Not synced by background workers. Managed via `/api/admin/hosts`. | `GET /api/hosts/{slug}` and embedded in show responses. |
| **Genres & Tags** | `manual` | PostgreSQL `Tags` (seeded by `Seeder`) | Not synced by background workers. Managed via `/api/admin/tags`. | `GET /api/genres` (`staleTime: 60 min`), `GET /api/genres/{slug}`. |
| **Editorial Picks (Home / Discover)** | `manual` | PostgreSQL `Picks` (demo seeded when `Seed:DemoContent=true`) | No background sync. Managed via `/api/admin/picks`. | Returned in `GET /api/discover` (`staleTime: 60 s`). |
| **Collections** | `manual` | PostgreSQL `Collections` (demo seeded when `Seed:DemoContent=true`) | No background sync. Managed via `/api/admin/collections`. | Returned in `GET /api/discover` and `GET /api/collections/{slug}`. |
| **Events** | `mixed` | WordPress (`events` post type) + `/api/admin/events` | `WordPressSyncWorker` syncs every **30 min** (creates/updates). Admins can CRUD via `/api/admin/events`. | `GET /api/events` and `GET /api/discover`. |
| **Competitions** | `mixed` | WordPress (`competitions` post type) + `/api/admin/competitions` | `WordPressSyncWorker` syncs every **30 min** (creates/updates; marks active by `active` category slug). Admins can CRUD via `/api/admin/competitions`. | `GET /api/competitions` and `GET /api/discover`. |
| **Search Results** | `automatic` | PostgreSQL `SearchText` columns across Shows, Episodes, Presenters, Tracks | Indexed automatically whenever rows are created/updated by workers, seeder, or admin API. Queried live on request. | `GET /api/search?q=...` as the user types. |
| **Live Chat Messages** | `automatic` | Users via SignalR (`/hubs/chat`) + PostgreSQL `ChatMessages` | Real-time broadcast via SignalR `ChatHub`. History persisted in PostgreSQL. | Initial history via `GET /api/chat/messages`; live updates pushed over SignalR WebSocket. |
| **Push Notifications & Inbox (Live-Now & Reminders)** | `automatic` | `NotificationWorker` + `ScheduleService` | Runs every **1 min**. Writes inbox rows and sends Expo push (if enabled) when a followed show goes live or a user's reminder is due. | `GET /api/me/inbox` + native push delivery. |
| **Push Notifications (New Episode)** | `automatic` | `WordPressSyncWorker` | Sent automatically to show followers when a newly imported, published episode is within `NotifyNewEpisodesWithinHours` (default 48 h). | `GET /api/me/inbox` + native push delivery. |
| **Push Notifications (Broadcast / Station News)** | `manual` | Admin API | Triggered only when an admin calls `POST /api/admin/notifications/broadcast`. | `GET /api/me/inbox` + native push delivery. |

---

## 2. Every Operation Matrix

### 2.1 Background Workers & Startup Operations

| Operation | Flag | Trigger / Frequency | What It Does |
| --- | --- | --- | --- |
| **Database Migrations** | `automatic` | API startup (`Database:MigrateOnStartup=true`) | Applies pending EF Core migrations to PostgreSQL. |
| **Initial Seeding (`Seeder`)** | `automatic` | API startup (`Seed:Enabled=true`) | Seeds shows, hosts, tags, weekly schedule slots (and demo episodes/picks/collections if `Seed:DemoContent=true`). |
| **Icecast Metadata Poll (`StreamMetadataWorker`)** | `automatic` | Every `PollSeconds` (default 15 s) | Updates in-memory `NowPlayingState` and appends track changes to `LivePlays`. |
| **WordPress Sync (`WordPressSyncWorker`)** | `mixed` | Every `SyncIntervalMinutes` (default 30 min) **or** manual trigger via `POST /api/admin/sync/wordpress` | Imports/updates shows, episodes (with page audio scraping), events, and competitions; notifies followers of new episodes. |
| **SoundCloud Sync (`SoundCloudSyncWorker`)** | `mixed` | Every `SyncIntervalMinutes` (default 60 min, off by default) **or** manual trigger via `POST /api/admin/sync/soundcloud` | Imports new tracks from configured SoundCloud users/playlists as episodes. |
| **Notification Dispatch (`NotificationWorker`)** | `automatic` | Every 1 min | Sends live-now and pre-show reminder notifications and cleans up logs older than 7 days. |

### 2.2 Public Read Operations (No Auth Required)

| Endpoint | Flag | How Data Is Retrieved |
| --- | --- | --- |
| `GET /health/live`, `GET /health/ready` | `automatic` | Live process & PostgreSQL health check. |
| `GET /api/config` | `manual` | Reads current server configuration (`appsettings.json` + env). |
| `GET /api/live` | `automatic` | Combines live `ScheduleService.GetNowAsync()`, in-memory `NowPlayingState`, and last 10 `LivePlays`. |
| `GET /api/live/tracks` | `automatic` | Reads recent rows from `LivePlays`. |
| `GET /api/schedule` | `automatic` | Computes schedule occurrences on the fly from `ScheduleSlots` + `ScheduleOverrides`. |
| `GET /api/shows`, `GET /api/shows/{slug}`, `GET /api/shows/{slug}/episodes` | `mixed` | Reads shows/episodes populated by WordPress/SoundCloud sync, seeder, and admin API. |
| `GET /api/episodes`, `GET /api/episodes/{id}` | `mixed` | Reads published episodes from PostgreSQL. |
| `GET /api/episodes/{id}/stream` | `mixed` | Returns direct `AudioUrl` or resolves SoundCloud stream URL on demand. |
| `GET /api/discover` | `mixed` | Aggregates manual picks/collections with synced/manual episodes, events, and competitions. |
| `GET /api/genres`, `GET /api/genres/{slug}` | `manual` | Reads tags/genres from PostgreSQL. |
| `GET /api/collections/{slug}` | `manual` | Reads curated collection and its episodes from PostgreSQL. |
| `GET /api/hosts/{slug}` | `manual` | Reads presenter profile and their shows from PostgreSQL. |
| `GET /api/search` | `automatic` | Live accent-insensitive query against `SearchText` columns. |
| `GET /api/competitions`, `GET /api/events` | `mixed` | Reads competitions/events synced from WordPress or created by admins. |
| `GET /api/chat/messages` | `automatic` | Reads recent visible chat messages from PostgreSQL. |

### 2.3 Authentication & User Operations (User-Driven)

| Operation / Endpoint | Flag | How It Works |
| --- | --- | --- |
| **Sign In** (`POST /api/auth/email/start`, `/email/verify`, `/apple`, `/google`) | `manual` | User initiates login; API validates code/token, creates/updates user, assigns `Admin` role if email is in `Auth:AdminEmails`, and issues JWT + refresh token. |
| **Token Refresh & Logout** (`POST /api/auth/refresh`, `/logout`) | `automatic` / `manual` | App refreshes access tokens automatically before expiry; logout is triggered manually by the user. |
| **Profile & Preferences** (`GET/PATCH /api/me`, `DELETE /api/me`) | `manual` | User views, updates display name/language/favorite genres, or deletes their account. |
| **Push Device Registration** (`PUT/DELETE /api/me/devices`) | `automatic` | App registers/removes the Expo push token automatically on sign-in/sign-out. |
| **Follows, Likes, Reminders, Playlists, Playback Progress** (`/api/me/follows`, `/likes`, `/reminders`, `/playlists`, `/progress`) | `manual` | User-initiated actions stored in PostgreSQL; playback progress is synced periodically while listening. |
| **Inbox** (`GET /api/me/inbox`, `POST /api/me/inbox/{id}/read`) | `mixed` | Populated automatically by workers or manually by admin broadcasts; marked read by user. |
| **Live Chat Send / Report / Block** (`/hubs/chat`, `POST /api/chat/messages/{id}/report`, `/api/me/blocks`) | `manual` | User sends messages over SignalR, reports messages, or blocks users. Messages reaching `AutoHideReportThreshold` are hidden automatically. |
| **Track Requests & Competition Entries** (`POST /api/shows/{showId}/requests`, `POST /api/competitions/{id}/enter`) | `manual` | Submitted by signed-in users and stored in PostgreSQL. |

### 2.4 Admin & Moderation Operations (`/api/admin`)

| Operation / Endpoint | Flag | How It Works |
| --- | --- | --- |
| **Content CRUD** (`/shows`, `/hosts`, `/tags`, `/schedule/slots`, `/schedule/overrides`, `/episodes`, `/collections`, `/picks`, `/competitions`, `/events`) | `manual` | Admin creates, updates, or deletes records directly in PostgreSQL via REST API. |
| **Manual Integration Sync** (`POST /api/admin/sync/{name}`) | `manual` | Admin wakes `wordpress` or `soundcloud` worker immediately via `SyncSignal`. |
| **Broadcast Notification** (`POST /api/admin/notifications/broadcast`) | `manual` | Admin sends a push/inbox message to all users or a show's followers. |
| **Competition Entries & Draw** (`GET /competitions/{id}/entries`, `POST /competitions/{id}/draw`) | `manual` | Admin views entries and randomly draws winners. |
| **Stats & User Management** (`GET /stats`, `GET /users`, `PUT /users/{id}/role`) | `manual` | Admin views platform metrics and updates user roles (`listener`, `moderator`, `admin`). |
| **Moderation** (`GET /chat/reports`, `POST /chat/messages/{id}/hide|unhide`, `POST /users/{id}/ban`, `GET/PATCH /requests`) | `manual` | Admin or moderator reviews reports, hides/unhides chat messages (pushed live via SignalR), bans users, and updates track request statuses. |
