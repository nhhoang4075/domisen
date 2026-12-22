# public

[Tiếng Việt](README.vi.md)

Files of the installable app: `manifest.webmanifest`, `sw.js` and `icons/`. The server serves `sw.js` and `icons/` at fixed paths (`server/src/pwa.ts`). PNG icons are drawn from the SVGs, for example `rsvg-convert -w 512 -h 512 icon.svg -o icon-512.png`.

## sw.js

Keeps only the page shell (HTML, JS, CSS, icons), network first with the cache as fallback. API and WebSocket are never cached, so device state is always real. It also shows Web Push messages `{ title, body, tag }`; the same tag replaces a notification and alerts again, and a click opens or focuses the dashboard.
