# Railway deployment

The cloud copy of Domisen at <https://domisen.nguyenhuyhoang.work>, written as code in `railway.ts` (Railway IaC, `partial = "domisen"`, so only the resources listed there are owned by the file). Deploys come from GitHub auto-deploy on `main`; never use `railway up`.

## Services

| Service | Build | Role | Exposure |
| --- | --- | --- | --- |
| `server` | `server/Dockerfile` (context: repo root) | API, WebSocket and dashboard | `domisen.nguyenhuyhoang.work`, health check `/api/health` |
| `mosquitto` | `broker/Dockerfile` | MQTT broker for the boards | TCP proxy to port 1883; `server` uses the private network |
| `Postgres` | Railway template, not in `railway.ts` | Database; `server` runs its migrations on start | private network |

All three run in Singapore (`asia-southeast1-eqsg3a`).

## Cost and reliability

- **No Serverless.** Railway puts a service to sleep only when it sends nothing for several minutes. `server` keeps an MQTT connection and a database pool, and `mosquitto` talks to the boards, so neither would sleep. A sleeping server would also miss gas and intrusion alarms.
- **Restart on failure**, at most 10 times, so a broken release stops instead of looping forever.
- **Watch patterns:** changes to documents, firmware or tests deploy nothing.
- **Caps:** one replica each, 1 vCPU, and 1 GB (`server`) or 0.5 GB (`mosquitto`) of memory, to bound a runaway process.
- **No broker volume:** boards publish their retained state again when they reconnect.
- **No overlap:** the old `server` stops before the new one starts, so rules and notifications never run twice.

## Variables

Written in `railway.ts`: connection settings, `TZ=Asia/Ho_Chi_Minh` (schedule rules use the local clock), `TRUST_PROXY=1` and `REQUIRE_ACCESS_PIN=1`.

Set once in the dashboard and kept with `preserve()`:

| Service | Variable | Value |
| --- | --- | --- |
| `mosquitto` | `MQTT_PASSWORD` | A long random password; the boards use the same one. |
| `server` | `ACCESS_PIN` | 6 digits or more. The keypad accepts digits only, up to 12. |
| `server` | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Optional, for push notifications. Use a pair of its own, not the one of a laptop. |

Until `MQTT_PASSWORD` and `ACCESS_PIN` exist, both services refuse to start.

## First deployment

1. `railway init` (project `domisen`), then `railway add --database postgres`. Keep the service name `Postgres`.
2. `railway config plan`, then `railway config apply`.
3. Set the variables above and deploy.
4. `railway domain status domisen.nguyenhuyhoang.work` shows the CNAME and TXT records. Create both in Cloudflare with the proxy off (DNS only).

## Pointing the boards at the cloud broker

Take the host and port of the TCP proxy of `mosquitto` (dashboard, Networking) and enter them in the setup page of each board with user `domisen` and `MQTT_PASSWORD`. The connection is plain MQTT: the password travels unencrypted, so do not reuse it anywhere else.

## Checking

`railway config plan` shows changes without applying them. `bunx tsc -p ../.railway/tsconfig.json`, run in `server/`, type-checks the file.
