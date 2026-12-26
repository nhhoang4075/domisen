# Domisen

[Tiếng Việt](README.vi.md)

A smart home model built on two ESP32 boards. The boards send sensor data and receive commands over MQTT; a server stores the data, runs automations and serves the web app.

<p align="center">
  <img src="docs/screenshots/overview.png" width="100%" alt="The Domisen web app on a computer and on two phones: home floor plan, living room devices and automation rules">
</p>

<p align="center">
  <img src="docs/images/system.svg" width="100%" alt="Two ESP32 boards, an MQTT broker, the server with PostgreSQL and the web app">
</p>

## Features

- Control lights, fan, door and clothesline from the web, by home mode or by voice.
- Monitor temperature, humidity, light, rain and gas, with charts and an event log.
- Gas safety handled on the board, intrusion detection while away, push notifications.
- Built-in automations, user-defined rules and schedules.

## Layout

| Folder | Content |
| --- | --- |
| `firmware/` | Programs for the `guard` and `comfort` boards (C++, PlatformIO) |
| `server/` | Server (Bun, TypeScript, PostgreSQL) |
| `web/` | Web app (React) |
| `broker/` | Mosquitto configuration |
| `.railway/` | Deployment on Railway |
| `docs/` | Documentation, in Vietnamese |

## Getting started

See [`docs/setup.md`](docs/setup.md). All documents: [`docs/README.md`](docs/README.md). Working rules: [`AGENTS.md`](AGENTS.md).
