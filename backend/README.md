# Nostos API

ASP.NET Core 10 Minimal API with EF Core (Npgsql), PostgreSQL 17, JWT auth with rotating refresh tokens, and SignalR live chat.

```
src/Nostos.Api/
  Auth/           JWT issuing and refresh rotation; Apple, Google and e-mail code sign-in
  Background/     Stream metadata poller, WordPress/SoundCloud sync, reminder and live push jobs
  Chat/           SignalR hub (/hubs/chat): rate limits, word filter, reports, bans
  Common/         Shared helpers
  Contracts/      Request/response DTOs (mirrored in mobile/src/api/types.ts)
  Data/           DbContext, migrations, seeder (schedule and shows snapshot from nostosradio.gr)
  Domain/         Entities
  Endpoints/      Public, Auth, Me, Admin route groups
  Integrations/   Icecast, WordPress, SoundCloud, Expo Push, SMTP clients
  Options/        Strongly typed configuration (every integration is configurable)
  Services/       Schedule, now-playing state, episode stream resolution, push fan-out
tests/Nostos.Api.Tests/   xUnit unit + API tests (WebApplicationFactory, PostgreSQL via Testcontainers)
```

## Run

**Docker (API and database):**

```bash
cp .env.example .env            # set JWT_SIGNING_KEY; never commit .env
docker compose up -d --build    # http://localhost:8080
```

**Running the API from source:**

```bash
docker compose up -d db         # Postgres on 127.0.0.1:5440
dotnet run --project src/Nostos.Api   # http://localhost:5080 (also reachable on your LAN)
```

`appsettings.Development.json` connects with the password `nostos`. Either set `POSTGRES_PASSWORD=nostos` in `.env` for local use, or override the connection string with user secrets:

```bash
dotnet user-secrets --project src/Nostos.Api set ConnectionStrings:Postgres "Host=localhost;Port=5440;Database=nostos;Username=nostos;Password=<yours>"
```

In Development:

- API docs are at `/scalar` (OpenAPI at `/openapi/v1.json`).
- `review@nostosradio.gr` signs in with code `123456` and is an admin.
- Demo picks and collections are seeded.

## Configuration

Every option lives in `appsettings.json` and can be overridden with environment variables using `__`, for example `Integrations__SoundCloud__ClientId`. See [`.env.example`](.env.example) and [docs/DEPLOYMENT.md](../docs/DEPLOYMENT.md).

## Migrations

The EF Core CLI is pinned in the local tool manifest (`dotnet-tools.json`):

```bash
dotnet tool restore
dotnet ef migrations add <Name> --project src/Nostos.Api
```

Migrations run automatically on startup (`Database:MigrateOnStartup`).

## Tests

```bash
dotnet test    # requires Docker for the PostgreSQL test container
```
