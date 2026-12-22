# services

[Tiếng Việt](README.vi.md)

Devices and the hub. They use ports from `core` and payloads from `protocol`.

## Device contract (`Device.h`)

- `id` is `<room>/<device>`.
- `begin` puts outputs in their initial state.
- `tick` runs every loop while the broker is connected and returns `true` when state must be published. Safety devices set `runsOffline` and are ticked without a broker too; their state is sent after reconnecting.
- A command that is not understood returns `false` with an error and changes nothing.
- State is retained by default and republished on reconnect. Event devices (card swipes) turn both off, so late subscribers never see old events.

## Files

| File | Responsibility |
| --- | --- |
| `Hub` | Registers devices, subscribes to commands, publishes state and uptime. Adding a device needs only `hub.add(...)`. Uptime is summed into 64 bits with 32-bit subtraction, so it does not reset when `millis()` wraps (about 49.7 days). |
| `DimmableLight` | PWM light; only id and output differ. `setOn` is for code on the board (touch button): on restores the remembered level. |
| `SwitchDevice` | On/off device. Board code can switch it with `setOn` and lock it on; the off command is then refused with the lock reason until `unlock`. |
| `SpeedFan` | PWM fan with `on` and `level` like a light, linear duty and kick-start. A command during the kick only changes the target. It always starts off. |
| `PositionDevice` | Servo with named positions. The first is the start position; with an empty list every command fails. |
| `BinarySensorDevice` | Debounced two-state input. Its change callback does not fire for the first read after boot. |
| `TouchToggle` | Toggles a light when a touch starts (value becomes true after debouncing). Holding does not repeat, release does nothing, the first read is not a touch. |
| `CardReaderDevice` | A swipe is an event: sent once, not retained, not resent. It is sent again if the UID differs, the card left and came back, or `repeatMs` passed. |
| `ClimateDevice` | Periodic temperature and humidity, first read at once. A failed read reports `null`, not the old value. |
| `GasSensorDevice` | Warm-up, averaged samples, alarm with hysteresis. Sends state when the alarm changes and periodically. If the off threshold is above the on threshold it is lowered to it, otherwise the alarm could stick. |
| `GasSafety` | Alarm on: buzzer and exhaust fan on, fan locked. The buzzer can still be silenced and stays silent until the next alarm. Alarm off: unlock and switch both off. |
| `LightSensorDevice` | Averaged samples, direction normalised (`4095 - raw` when AO falls in bright light), "dark" with hysteresis. |
| `RainSensorDevice` | Averaged samples, two thresholds, and a change must hold for a while. The first read is the current state, not a change. |
| `DisplayDevice` | Text commands; a bad command changes neither state nor screen. |
