# web/src

[Tiếng Việt](README.vi.md)

Logic lives in plain functions so it can be tested without a DOM; components only draw.

| File | Responsibility |
| --- | --- |
| `main.tsx`, `Root.tsx`, `App.tsx` | Entry, PIN gate, frame with tabs. |
| `api.ts`, `auth.ts` | REST calls, the PIN token and the random key that identifies this browser. |
| `pin.ts`, `sessions.ts` | Checks for a new PIN and the "last used" wording. |
| `useHouse.ts`, `houseState.ts` | WebSocket `/ws` and the state built from it. |
| `shared.ts` | Reuses the server's device list, command checks and types (one source, no copies). Those files are plain TypeScript. |
| `pending.ts` | Commands waiting for the board. |
| `confirm.ts`, `mode.ts`, `rain.ts` | Questions before risky actions. |
| `pages.ts`, `route.ts` | Tab paths (also served by the server) and in-page navigation. Old `#` links are rewritten to paths. |
| `modes.ts`, `shortcut.ts` | The four modes (must match `server/src/core/modes.ts`) and `?mode=` shortcuts. |
| `cache.ts` | Page data kept while switching tabs, so a tab opens at its final size. Cleared on lock. |
| `listen.ts` | One speech recognition session. iOS often never marks a result final, so 1.5 s without a new word ends the sentence, and the stop button acts on what was heard. |
| `voice.ts` | Vietnamese phrase to command. |
| `rulesText.ts`, `schedule.ts` | Rule sentences, templates and schedules. |
| `chart.ts`, `csv.ts`, `boards.ts`, `deviceText.ts`, `look.ts` | Chart maths, CSV, board and device wording, device appearance. |
| `viewport.ts` | Puts the fixed bars back after the iPhone keyboard closes. |
| `numberInput.ts` | Number field logic. |
| `layout.ts` | Rooms and device positions, in the `45 55 470 322` view box of the plan in `docs/plan/plan.html`. |
| `theme.ts`, `font.ts`, `motion.ts` | Theme, font and reduced motion, remembered per browser. |
| `pwa.ts`, `push.ts` | Service worker registration and Web Push. |
| `ui.tsx`, `tip.tsx`, `icons.tsx`, `logo.tsx`, `notify.ts`, `styles.css` | Shared pieces. The logo source is `design/logo/mark.svg`; the door icons follow Lucide (ISC). |

## Rules

- **Auth:** a rejected token (expired or PIN changed) returns to the PIN screen. Blocked `localStorage` (private mode) keeps the token until reload. Browsers cannot set WebSocket headers, so the token goes in `?token=`.
- **Stored preferences:** accessing `localStorage` can throw, so every access is wrapped; theme falls back to the system, font to Geist. `styles.css` reads `data-theme`, `data-font` and `data-motion` on `<html>`.
- **Routing:** tabs use the URL hash; old Vietnamese hashes still work.
- **Stale data:** after the socket drops the page is dimmed so old values are not trusted.
- **Pending commands:** the board always answers with state or an error, so silence after the timeout means the command was lost. Each command warns once. It is marked before the request because a local board can answer first.
- **Confirmations:** pure functions return the question or `null`. Without a listening dialog, the answer is yes only outside a browser, so a door never opens without being asked.
- **Schedules:** a schedule is a user rule with a one-minute window and one command. The alarm cannot be scheduled and the door can only be scheduled to close. A rule opens in the schedule form only when the form can show it exactly, otherwise in the condition editor, so saving never drops anything. Editing keeps a custom name and renews an automatic one.
- **Voice:** longer device names come first ("quạt hút" is not "quạt"); "cửa sổ" is a sensor and must not be read as the door.
- **CSV:** a BOM makes Excel read Vietnamese. Cells starting with `= + - @` or tab get a leading `'` (OWASP CSV injection), since names in the log are user text.
- **Charts:** round tick steps (1, 2, 5 × 10^n); `include` keeps threshold lines in view; a `null` reading breaks the line.
- **Numbers:** an input bound directly to a number cannot be emptied, so the field keeps its own text and only reports valid values; on blur it clamps or restores.
- **Push:** the VAPID key is URL-safe base64 converted to bytes; `serviceWorker.ready` can wait forever, so it has a time limit.
- **CSS:** dark colours are defined twice (system and chosen) and a test keeps them equal. Token structure follows Xóm: neutrals first, cards in trays, floating bars.
