# services

[Tiếng Việt](README.vi.md)

Behaviour on top of the ports.

| File | Responsibility |
| --- | --- |
| `domisen.ts` | The centre of the server, like the board's `Hub`: receives MQTT, updates the house, stores readings and events, pushes changes to the web, sends commands. |
| `boardWatch.ts` | Warns about silent or offline boards. |
| `fixedRules.ts` | Built-in comfort rules (not safety rules). |
| `modes.ts` | One-touch modes, door cards and the away alarm. |
| `userRules.ts` | Runs user rules. |
| `sessions.ts` | Signed-in devices: create, reuse, rename, sign out. Kept in memory, written to the store. |
| `pushNotifier.ts` | Sends danger alerts to phones. |

## Rules

- **domisen:** retained messages replayed on connect only set state; they are not changes. A command does not wait for the board; the new state arrives over MQTT. A failed write never stops the rest. The server's own `mode/state` is not read back.
- **boardWatch:** boards send uptime every 5 s, so 30 s of silence means about 6 missed messages. A board offline for longer is raised to danger and logged once per outage.
- **fixedRules:** turn the ceiling light on in the dark and off when bright, the fan when hot, pull the clothesline in when it rains. A rule only turns off what it turned on; if a person takes over (or the light is switched off any way) it lets go. Modes can pause a rule.
- **modes:** choosing the current mode runs it again. Manual door use cancels the auto-close. The "invalid card" text is shown briefly, then the old text returns. The gas simulation is for demos where a real lighter is not allowed. Disarming clears the intrusion alert and stops the buzzer unless there is gas.
- **userRules:** a rule fires on the change from false to true, not while it stays true, at most once per cooldown so two rules cannot toggle forever. Time conditions are re-checked periodically. Saved rules, retained messages and new rules only record whether the condition holds; they run next time. Editing or deleting a rule cancels its delayed commands.
- **pushNotifier:** each danger alert is sent once while active; alerts already active at start count as sent. Unsubscribed devices (`gone`) are removed.
- **domisen, outside commands:** the broker echoes our own `cmd` messages back. Each sent one is remembered for 30 seconds; a `cmd` that matches none was published by someone else and is logged as a warning.
- **sessions:** "last seen" is written at most once a minute unless the address changes.
