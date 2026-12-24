# adapters_esp32

[Tiếng Việt](README.vi.md)

The only code that touches ESP32 hardware, WiFi and libraries. Pins and channels are passed in by each board's `main.cpp`.

## Files

| File | Responsibility |
| --- | --- |
| `ArduinoClock.h` | Clock port. |
| `Dht22Sensor` | DHT22 with the Adafruit library; reads at most every 2 s. |
| `Esp32AnalogIn` | 12-bit ADC1, 11 dB attenuation (up to about 3.3 V). ADC1 pins only (GPIO32 to 39), so it works with WiFi on. |
| `Esp32DigitalIn` | Input, optional internal pull-up (not on GPIO34 to 39). |
| `Esp32DigitalOut` | Relay output; the off level is set before the pin becomes an output so the relay does not flicker. |
| `Esp32Pwm` | LEDC PWM, one channel per output. |
| `Esp32ToneOutput` | Passive buzzer: 50 % square wave when on, pin released when off. |
| `Rc522Reader` | RC522 over SPI, 3.3 V. Reads the version register to check wiring (0x91 or 0x92) and halts a card after reading it. |
| `Ssd1306Display` | 128x64 OLED with U8g2. Checks the I2C address first because U8g2 cannot tell if the screen exists. Unifont lines are 16 px high (4 lines, 16 Latin characters), `vietnamese2` because `vietnamese1` lacks `Ư`. Text is centred both ways. |
| `NvsNetConfigStore` | Settings in flash (NVS), surviving power loss and reflashing. `ssid` is written last and marks a complete record. |
| `MqttTransport` | WiFi and MQTT. |
| `SetupPortal` | Setup WiFi, web server and DNS. |

## MqttTransport

- Blocking is kept short, because `hub.loop()` does not run during it, including the gas safety rule. Library defaults are 3 s (TCP) and 15 s (CONNACK); 1 s and 2 s are plenty on a LAN. TCP is connected first so PubSubClient skips its own connect.
- If the broker stays lost, WiFi is restarted. The board is not rebooted: guard keeps its safety rule offline and would otherwise need 60 s to warm the gas sensor again.
- Settings saved from the setup page override the defaults; without WiFi or broker the portal opens. New settings apply without reboot.
- A clean `disconnect()` drops the last will, so the board publishes "offline" itself before changing settings.
- `.local` hosts are resolved again before every attempt because the IP may have changed. Backoff grows up to 15 s.
- TLS (`setup::needsTls`) trusts only the CA in `BrokerCa.h`. The certificate dates are not checked by this ESP32 core, so no clock sync is needed. The handshake can block up to 5 s when reconnecting over a bad link, and the gas rule waits during it.

## SetupPortal

- AP + STA: the board keeps trying the router while the setup WiFi is on.
- Captive portal probes from phones and computers are redirected so the page opens by itself. Scanning does not block.
- The ESP32 cannot scan while it is joining a network. If the board is not connected, it stops joining for the few seconds a scan takes, then joins again.
- Only requests that arrive through the setup WiFi are served: the destination must be the AP address, the sender must be inside the AP subnet, and a POST `Origin` must be the board's own page. Otherwise the answer is 403. The server also listens on the home network, where a stranger or a malicious web page must not change settings.
- The "connecting" page polls `/status` every second.
