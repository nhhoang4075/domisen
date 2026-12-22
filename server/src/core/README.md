# core

[Tiếng Việt](README.vi.md)

Pure rules and types: no sockets, no database. `web` imports `types.ts` for types only.

| File | Responsibility |
| --- | --- |
| `ports.ts` | Interfaces to the outside: broker, store, push sender, clock, logger. |
| `types.ts` | Types shared with the web. |
| `topics.ts` | The only place that builds `domisen/...` topics, like `protocol/Topics.h` in firmware. |
| `devices.ts` | Device list, taken from `docs/mqtt-topics.md`; used to check commands and draw the web. |
| `commands.ts` | Checks a command before it is sent. The board checks again and has the last word; unknown fields are dropped. |
| `describe.ts` | Short Vietnamese sentences for the event log. |
| `house.ts` | Latest state of every device and board, in memory. |
| `alerts.ts` | Active alerts; raising one again keeps its start time. Most severe first, then oldest. |
| `access.ts` | Shared PIN, its saved hash and tokens. |
| `sessions.ts` | Signed-in device types and the device name read from the browser. |
| `modes.ts` | The four modes and the commands of each (`docs/server.md`). |
| `ruleSettings.ts` | Switches and thresholds of the built-in rules. |
| `userRules.ts` | Rules made by the user: "if all conditions hold, do the actions". |
| `history.ts` | Which readings can be charted. Only listed pairs, so `/api/history` cannot read arbitrary fields. |
| `push.ts` | Checks push subscriptions and writes notification payloads. |

## Rules

- **Commands:** the board only accepts precomposed (NFC) Vietnamese, and macOS often types decomposed text, so it is normalised here.
- **House:** losing a board clears its uptime. "offline" is sent by the broker (last will), so it does not count as hearing from the board. Uptime is only sent while connected, so it means online even if the server started later.
- **Access:** a token is `<expiry>.<session>.<HMAC-SHA256>` with a key derived from the PIN, so tokens survive restarts and die when the PIN changes. A PIN changed in the app is stored as a scrypt hash together with a digest of `ACCESS_PIN`; once `ACCESS_PIN` itself changes, the stored PIN is ignored, which is the way back in when it is forgotten. Tokens last 30 days; too many wrong tries (counted per IP) lock for a while, and 30 wrong tries from all addresses in 10 minutes lock every login, in case the address can be faked. No PIN means no lock.
- **Modes:** `domisen/mode/set` accepts `{"mode":"away"}` or plain `away` (easy in MQTTX). Devices not listed keep their state. The door opened by "home" closes by itself; "away" waits before arming so people can leave.
- **Rule settings:** a patch is merged and validated; unknown keys or bad values change nothing. Saved settings are merged over the defaults so older records still work.
- **User rules:** a time window `[from, to)` with `to < from` crosses midnight and uses the server's clock. A missing or failed reading makes a condition false. Card swipes are events, not states.
- **Push:** only real browser push services are accepted as `endpoint`, otherwise anyone with a token could make the server call any address. The same `tag` replaces a notification silently (macOS shows no banner), so every alarm occurrence and every test gets its own tag.
