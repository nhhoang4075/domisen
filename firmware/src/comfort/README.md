# comfort (ESP32 B)

[Tiếng Việt](README.vi.md)

Living room, bedroom and balcony. `main.cpp` only assembles adapters, devices and the hub. See `docs/architecture.md`.

## Pins

| Device | Pin | Notes |
| --- | --- | --- |
| Ceiling light | GPIO15, LEDC 0 | Moved from GPIO25 on 17 December 2026. |
| Night light | GPIO13, LEDC 1 | Moved from GPIO26 on 17 December 2026. |
| Living room fan | GPIO16, LEDC 4 | LR7843 MOSFET module. |
| DHT22 | GPIO14 | |
| TTP223 touch button | GPIO19 | HIGH means touched. Moved from GPIO27 because of noise. |
| Rain sensor | GPIO39 (VN, input only), ADC1 | Reads AO. |
| Light sensor (LDR with LM393) | GPIO34, ADC1 | Reads AO, powered from 3.3 V, DO unused. |
| Clothesline servo SG90 | GPIO32, LEDC 3 | Angles are constants, tune when mounting. |

## Fan tuning

The module has an EL817 optocoupler, which is slow, so the PWM frequency is not 25 kHz. Try another frequency if the fan whines. The fan uses LEDC 4, a different timer pair from the lights (0, 1) and servos (2, 3). The minimum duty is the lowest duty that keeps a spinning fan turning (level 1). The kick-start time is how long it runs at full power when going from stopped to a low duty.

## Rain thresholds

AO is used instead of DO because the knob on the module only gives "always on" or "always off". AO drops as the plate gets wet. Measured on 21 December 2026 without extra resistors: dry 4095, drops of water 2100 to 2400, film left after rain about 3300 to 3800. The thresholds sit between with a wide hysteresis, so a remaining film still counts as rain.

## Light sensor

The three constants are provisional until measured on the real module (does AO rise or fall when covered; values in a bright room, a dark room and at dusk). `light_raw` always means larger is brighter. See `docs/mqtt-topics.md`, light sensor section.

## Local rules

Touching the button toggles the ceiling light on the board, even without network (`services/TouchToggle`).
