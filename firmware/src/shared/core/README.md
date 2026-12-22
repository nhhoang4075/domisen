# core

[Tiếng Việt](README.vi.md)

Pure rules and the ports they need. No Arduino, network, JSON or pin numbers, and no reading of the clock: time is passed in.

## Files

| File | Responsibility |
| --- | --- |
| `Ports.h` | Interfaces the rules need from outside; only adapters know the hardware. |
| `Light.h` | Dimmable light state. |
| `Fan.h` | Speed fan rules. |
| `Gas.h` | Gas alarm with hysteresis. |
| `Hysteresis.h` | Generic flag with two thresholds. |
| `LightSensor.h` | Normalises the sensor direction and the "dark" flag. |
| `LinkRecovery.h` | When to restart the link after the broker has been lost too long. |
| `Servo.h` | Servo angle to PWM duty. |
| `DisplayText.h` | Which text the OLED can show. |

## Port contracts

| Port | Contract |
| --- | --- |
| `PwmOutput` | Duty 0.0 to 1.0; the adapter clamps and converts to hardware resolution. |
| Climate sensor | Returns `nullopt` when a read fails, never NaN. Temperature in °C, relative humidity in %. |
| Digital output | `on` is the logical meaning; active-low relays are the adapter's job. |
| Digital input | `true` when the pin is HIGH. |
| Analog input | Raw 12-bit value 0 to 4095, one sample per call. |
| Card reader | `poll()` returns the UID of a newly presented card as upper-case hex without spaces, or empty. Ignoring a held card is the device's job. |
| Text display | One list item per line. |
| Transport | Reconnects and resubscribes by itself. `publish` returns `false` when not connected. Subscriptions made before connecting are kept. The connect handler runs after every (re)connection. |

## Rules

- **Gas:** turns on at `raw >= onRaw`, off only below `offRaw`; values between keep the previous state, so the alarm does not flicker. Requires `offRaw < onRaw`.
- **Hysteresis:** the high variant turns on at `>= onAtOrAbove` and off below `offBelow`; the low variant turns on below `onBelow` and off at `>= offAtOrAbove`.
- **Light:** level 1 to 100 is remembered while off. In a command, `level > 0` sets the level and turns on unless `on` says otherwise, `level = 0` turns off and keeps the old level, and `on` has the final word. Gamma correction makes 0 to 100 look even to the eye.
- **Fan:** shares the light's state. A small fan does not spin at low duty, so levels 1 to 100 map linearly from `minDuty` to 1.0 (no gamma). Off is duty 0. A stopped fan needs more duty than a spinning one, so going from 0 to a duty below 1.0 first runs at full power (kick-start).
- **Light sensor:** raw values are normalised so that larger is brighter. Dark turns on below `darkBelow` and off at `>= brightAtOrAbove`.
- **Link recovery:** recover when the link has been down for `afterMs` and at least `afterMs` passed since the last attempt. Unsigned subtraction keeps it right when `millis()` wraps.
- **Servo:** 20 ms period (50 Hz), angles outside 0 to 180 are clamped, the longest pulse is about 2.4 ms.
- **Display text:** ASCII plus precomposed (NFC) Vietnamese letters, matching the font `u8g2_font_unifont_t_vietnamese2`. The table is sorted for binary search. Broken or 4-byte UTF-8 is rejected.
