# web

[Tiếng Việt](README.vi.md)

Smart home dashboard: control devices, live state, temperature charts, gas alerts, automation settings. React 19 and TypeScript; Bun bundles it when the server serves the page (no Vite or webpack). The interface is in Vietnamese. Source files carry no comments; see the README in each folder.

## Run

The server serves the web on the same address as the API. Follow [`server/README.md`](../server/README.md) and open <http://localhost:3000>, or the server's IP from a phone on the same WiFi. With `bun run dev` in `server/`, editing `web/src` reloads the page.

## Features

| Tab | Content |
| --- | --- |
| `/` | Clickable floor plan, room panel, recent events, who came home, temperature and humidity. |
| `/charts` | Temperature, humidity, gas, light and rain over 1 h, 6 h, 24 h or 7 days, with threshold lines. |
| `/automation` | Built-in rules, user rules, schedules and templates. |
| `/log` | Events by day, filters, older pages, CSV export. |
| `/settings` | Boards, door cards, theme, push notifications, PIN lock, gas simulation. |

Always visible: the four modes, voice command button and alert strip.

- **Phone shortcuts:** the manifest links to `/?mode=sleep|away|home|guest`. A shortcut only shows a confirmation and never changes the mode by itself, so a link someone sends cannot open the house. Only Chrome and Edge on Android show them.
- **Feedback:** a ring circles a device icon until the board reports state, and the row says "không phản hồi" after 5 s. A refused command shows the board's reason. Opening the door, choosing "home" and leaving "away" ask first. A lost WebSocket dims the page. Text on coloured backgrounds keeps 4.5:1 contrast in both themes.
- **Voice:** browser Web Speech API, `vi-VN`, Chrome and Edge only (hidden elsewhere). Needs `localhost` or `https`; Chrome sends audio to Google. Understood phrases are listed in `test/voice.test.ts`.

## Installing on a phone

The browser only allows installing, service workers and the microphone over `https` or `localhost` ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable)). The phone must be on the same WiFi as the server.

- **Plain http:** open `http://<laptop IP>:3000` and use "Add to Home Screen". Everything works except the full app, offline shell, push and voice.
- **https with [mkcert](https://github.com/FiloSottile/mkcert):**
  1. `brew install mkcert` (Windows: `choco install mkcert`), then `mkcert -install`.
  2. `cd server && mkdir certs && mkcert -cert-file certs/cert.pem -key-file certs/key.pem localhost 127.0.0.1 <laptop IP>`
  3. Set `TLS_CERT_FILE=certs/cert.pem` and `TLS_KEY_FILE=certs/key.pem` in `server/.env` and restart. `server/certs/` is git-ignored.
  4. Send `rootCA.pem` from `mkcert -CAROOT` to the phone and trust it. **Never send `rootCA-key.pem`.** On iPhone also enable it under Certificate Trust Settings.
  5. Open `https://<laptop IP>:3000` and install.

Boards and the broker are unaffected: HTTPS is only between browser and server.

**Push notifications** (gas, intrusion, long board outage) need https, and on iPhone the installed app (iOS 16.4+). Run `bunx web-push generate-vapid-keys`, set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` in `server/.env`, then enable it in the Settings tab. See `docs/server.md`.

## Checks

| Command (in `web/`) | Job |
| --- | --- |
| `bun test` | State, charts, voice, rule text, floor plan, component HTML, service worker. |
| `bun run typecheck` | TypeScript. |
| `bun run build` | Bundles to `web/dist` to catch import errors. |
