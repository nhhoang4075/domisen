# Firmware

[Tiếng Việt](README.vi.md)

Two ESP32 boards built with PlatformIO (Arduino framework): `guard` (door, kitchen, security) and `comfort` (living room, bedroom, balcony). Code follows ports and adapters: rules are pure and run on a laptop, hardware lives only in adapters and in each board's `main.cpp`. Source files carry no comments; the reasoning is in the README of each folder.

## Folders

| Folder | Content |
| --- | --- |
| `src/guard`, `src/comfort` | Wiring of one board: pins, tuning constants, devices, safety rules. |
| `src/shared/core` | Pure rules and the ports (interfaces) they need. |
| `src/shared/protocol` | MQTT topic names and JSON payloads. |
| `src/shared/services` | Devices and the `Hub` that connects them to the broker. |
| `src/shared/setup` | Network settings and the setup page (captive portal), pure part. |
| `src/shared/adapters_esp32` | Real hardware, WiFi and MQTT. |
| `src/shared/adapters_fake` | Fakes used by tests. |
| `test` | Native tests. |
| `tools` | Build and check scripts. |
| `include` | Local configuration. |

## Commands

| Command | Job |
| --- | --- |
| `pio test -e native` | Tests for core, protocol, services and contracts, no board needed. |
| `pio run -e guard`, `pio run -e comfort` | Build one board. |
| `pio run -e comfort -t upload` | Flash one board (one USB board at a time). |
| `bash tools/check-purity.sh` | Fails if pure code depends on hardware or adapters. |
| `bash tools/setup-editor.sh` | Editor support for Zed, see `tools/README.md`. |

## Configuration

Copy `include/domisen_config.example.h` to `include/domisen_config.h` (git-ignored) and fill it in.

| Name | Meaning |
| --- | --- |
| `WIFI_SSID`, `WIFI_PASS` | Default network, used while nothing is saved on the board. |
| `MQTT_HOST`, `MQTT_PORT` | Broker address. The host is the IP of the machine running Mosquitto (macOS: `ipconfig getifaddr en0`, Windows: `ipconfig`). A name outside the home network is reached over TLS, see `.railway/README.md`. |
| `MQTT_USER`, `MQTT_PASS` | Leave empty if the broker has no password. |
| `SETUP_AP_PASS` | Password of the board's setup WiFi (`Domisen-guard`, `Domisen-comfort`), at least 8 characters. A shorter one leaves the setup WiFi open. Without the define the default is `domisen-setup`. |

Settings saved from the setup page override these defaults, see `src/shared/setup/README.md`.
