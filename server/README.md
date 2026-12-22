# server

[Tiếng Việt](README.vi.md)

Bun and TypeScript. Receives MQTT, stores data in PostgreSQL, serves the REST API, WebSocket and web app. Behaviour, API and tables: [`docs/server.md`](../docs/server.md). MQTT contract: [`docs/mqtt-topics.md`](../docs/mqtt-topics.md). Source files carry no comments; each folder under `src` has a README.

## Setup (once)

macOS:

```bash
brew install oven-sh/bun/bun postgresql@16
brew services start postgresql@16
createdb domisen
```

Homebrew creates a PostgreSQL user with your account name and no password, so `DATABASE_URL=postgres://localhost:5432/domisen`.

Windows: install Bun (`powershell -c "irm bun.sh/install.ps1 | iex"`), install PostgreSQL 16 with the installer and note the `postgres` password, then run `CREATE DATABASE domisen;` in SQL Shell. `DATABASE_URL=postgres://postgres:PASSWORD@localhost:5432/domisen`.

Both:

```bash
bun install                       # in the repository root, installs server and web
cd server
cp .env.example .env              # Windows: copy .env.example .env
```

Fill in the broker password and `DATABASE_URL`. Never commit `.env`.

## Run

The broker must be running (see [`broker/`](../broker/README.md)).

```bash
cd server
bun run start      # or bun run dev to restart on code changes
```

Tables are created on first run. You are done when you see `Server running at http://localhost:3000/` and `Connected to broker ...`. The dashboard is at <http://localhost:3000> (`web/`). Installing on a phone: [`web/README.md`](../web/README.md).

```bash
curl -X POST http://localhost:3000/api/devices/living/ceiling-light/cmd -d '{"on":true,"level":70}'
```

## Checks

| Command | Job |
| --- | --- |
| `bun test` | Core, services, API, MQTT adapter (an Aedes broker runs inside the test) and the in-memory store. No broker or PostgreSQL needed. The HTTPS test needs `openssl` and is skipped without it. |
| `TEST_DATABASE_URL=postgres://.../domisen_test bun test` | Adds the `PostgresStore` contract tests. The database name must end in `_test` because the tests wipe it. |
| `bun run typecheck` | TypeScript type check. |

`Dockerfile` builds the cloud image (context: repo root), see `.railway/README.md`.
