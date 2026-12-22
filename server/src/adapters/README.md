# adapters

[Tiếng Việt](README.vi.md)

| File | Responsibility |
| --- | --- |
| `mqtt.ts` | Real broker with [MQTT.js](https://github.com/mqttjs/MQTT.js#readme). Subscribes `domisen/#` only once a message handler is registered, because the broker sends retained states just once at subscribe time and earlier ones would be dropped. Reconnects after 2 s and subscribes again each time. `close` also fires when the first connect fails, `offline` when an open connection drops. |
| `postgres.ts` | Store with Bun's built-in [SQL client](https://bun.com/docs/runtime/sql). |
| `webpush.ts` | [web-push](https://github.com/web-push-libs/web-push) 4.0.0 (RFC 8291 encryption, VAPID). The subject must be `mailto:` or `https:`; bad keys throw. `sendFn` lets tests replace sending. |
| `memory.ts` | Fakes for all ports, like firmware's `adapters_fake`: records what was sent, simulates messages and reconnects, and moves a fake clock running due timers in order. |

## postgres.ts

- `migrate` runs the files in `migrations/` that have not run, in name order, each in a transaction. A migration is identified by its number prefix, so renaming a file does not run it again.
- JSON is passed as a string and cast `::text::jsonb` because Bun 1.4.3 has no `sql.json`; without `::text` Bun would encode it twice.
