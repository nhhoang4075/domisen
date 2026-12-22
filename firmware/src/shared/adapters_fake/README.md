# adapters_fake

[Tiếng Việt](README.vi.md)

Fakes used by native tests. They behave like the real adapters (for example PWM clamps to 0..1) and expose methods to drive inputs and read outputs.

| File | Behaviour |
| --- | --- |
| `FakeTransport.h` | Records published messages, simulates connect, disconnect and incoming messages. A message reaches the handler only if its topic was subscribed, as with a real broker. |
| `FakeCardReader.h` | Each `poll` takes one queued result; an empty queue means no card. |
| `FakeClimateSensor.h` | The next reading is set by the test; empty means a failed read. |
| Other fakes | One per port, holding the last value. |
