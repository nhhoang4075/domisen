# server/src

[Tiếng Việt](README.vi.md)

Ports and adapters. `core` and `services` know only the ports, so they are tested with fakes.

| File or folder | Responsibility |
| --- | --- |
| `main.ts` | Entry point: reads config, connects PostgreSQL and the broker, wires the parts. |
| `config.ts` | Settings from the environment (Bun loads `server/.env`). Missing settings stop the server with a clear message; nothing is guessed. |
| `http.ts` | REST API and WebSocket with `Bun.serve`. |
| `pwa.ts` | Fixed-path files of the installable app. |
| `core/` | Pure rules and types. |
| `services/` | Behaviour that uses the ports. |
| `adapters/` | MQTT, PostgreSQL, Web Push and fakes. |
| `types/` | Minimal type declarations for `web-push` 4.0.0, which ships none. |

## main.ts

- TLS files are read at start; a missing one stops with its name. Invalid VAPID keys also fail at start instead of being skipped.
- Shutdown has a time limit: a hung server still connected to the broker would send duplicate commands next to a new one. A second Ctrl+C exits at once. Open WebSockets are closed, otherwise `stop()` waits forever.

## http.ts

- Paths and payloads are listed in `docs/server.md`. The web sends commands over REST; the WebSocket only pushes.
- Every `/api` path except the public ones needs `Authorization: Bearer <token>` when a PIN is set; the WebSocket uses `?token=` because browsers cannot set its headers.
- `HttpError` becomes its status, anything else 500.
- History points are sized for about 360 per chart, at least 10 s (the board sends every 10 s).
- Without VAPID settings only `/api/push/key` exists and returns 404, so the web hides the button.
- A recently swiped unknown card stops being "unknown" once it is registered.
- TLS takes PEM contents, not paths. `protectRoutes` wraps handlers and loses Bun's types; they are checked where defined.

## pwa.ts

`pageRoutes` serves the web app at every tab path in `web/src/pages.ts`, so reloading `/charts` works.

The service worker must be at `/sw.js` to control the whole page and the manifest points to `/icons/...`, so these files bypass Bun's bundler. They are sent with `no-cache` so phones pick up a new `sw.js` on the next open.
