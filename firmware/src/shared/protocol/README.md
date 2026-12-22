# protocol

[Tiếng Việt](README.vi.md)

The only place that builds topic names and encodes or decodes payloads. The convention is in `docs/mqtt-topics.md`.

`Topics.h`: device ids are `<room>/<device>` (for example `living/ceiling-light`); boards (nodes) are `guard` and `comfort`.

## Payloads

| File | Payload |
| --- | --- |
| `Switch` | `{"on":true}` or `{"on":false}`; anything else is an error. |
| `Light` | Dimmable light command and state; returns `false` with an error for invalid input. |
| `Position` | `{"position":"open"}`. A missing field, wrong type or unknown name gives one error listing the valid names. |
| `Display` | Text command and state. |
| `CardReader` | `{"uid":"A3F2197C"}`, or `{"uid":null}` before any card. |
| `Climate` | `{"temp":27.5,"humidity":62}` (one decimal), or both `null`. |
| `Gas` | `{"ppm_raw":1830,"alarm":true}`; while warming up `ppm_raw` is `null`. |
| `LightSensor` | `{"light_raw":2310,"dark":false}`; `light_raw` is `null` before the first read. |
| `RainSensor` | `{"rain_raw":3920,"raining":false}`; both `null` before the first read. |
| `BinarySensor` | Two-state sensor state. |
| `Error` | `{"error":"..."}`, published to `.../error` when a command is not understood. |
