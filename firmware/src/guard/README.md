# guard (ESP32 A)

[Tiếng Việt](README.vi.md)

Door, kitchen and security. `main.cpp` only assembles adapters, devices and the hub. See `docs/architecture.md`.

## Pins

| Device | Pin | Notes |
| --- | --- | --- |
| Door servo SG90 | GPIO4, LEDC 2 | Angles are constants, tune when mounting. |
| RC522 card reader | SS 16, SCK 17, MOSI 5, MISO 18, RST 19 | SPI through the GPIO matrix. 3.3 V only. |
| Buzzer (passive module, 5 V) | GPIO27, LEDC 4 | See below. |
| Exhaust fan relay | GPIO32 | `false` means the relay pulls in on HIGH; use `true` for an active-low module. |
| MQ-2 gas sensor | GPIO35 (ADC1) | AO goes through two 10 kΩ resistors (divider). |
| MC-38 window contact | GPIO26, `INPUT_PULLUP` | One wire to the pin, one to GND. Magnet near (closed) reads LOW, away or unplugged reads HIGH (open). |
| OLED SSD1306 | SDA 21, SCL 22 | I2C address 0x3C. |

## Buzzer

The module only sounds while it receives pulses, so it is driven by `Esp32ToneOutput` at `kAlarmToneHz`. Its I/O line is pulled up to 5 V and triggers low. The pin is released to input when off, because a 3.3 V HIGH does not switch it fully off and the buzzer gets hot. LEDC channels share a timer in pairs, so channel 4 is used to keep the frequency independent from the servo on channel 2.

## Gas thresholds

Chosen by the project owner on 8 November 2026 from measured values (one state message every 5 seconds):

| Situation | Raw value |
| --- | --- |
| Clean air | 0 to 30 |
| Lit lighter in front of the sensor | 60 to 90 |
| Unlit gas from a lighter | 1485, 942, 530, 421, then below 50 after about 30 s |

The thresholds (on 1200, off 1000) sit inside the accurate ADC range (150 to 3100 mV at the pin) and about 40 times above clean air. Lower them for more sensitivity, raise them for fewer false alarms. `kGasAlarmOffRaw` must stay below `kGasAlarmOnRaw`.

## Safety

With gas detected, the buzzer and the exhaust fan turn on locally, even without network, and the fan cannot be turned off by command (`services/GasSafety`).
