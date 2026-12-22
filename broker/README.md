# broker

[Tiếng Việt](README.vi.md)

Mosquitto configuration for Domisen, the same on macOS and Windows. Only **one machine** in the team runs the broker; the others point `MQTT_HOST` in the firmware at its IP.

```bash
cd broker
mosquitto_passwd -c passwd domisen    # once, asks for the password twice
mosquitto -c mosquitto.conf           # keep this window open; Ctrl+C stops it
```

- `passwd` is not committed. Send the password to the team in a private message.
- Run the broker only on a trusted network (a private network or a phone hotspot).
- Windows: install Mosquitto from https://mosquitto.org/download/, add the install folder to PATH, then run the same commands.
- If Mosquitto already runs through `brew services`, stop it first to free port 1883: `brew services stop mosquitto`.

`Dockerfile`, `start.sh` and `railway.conf` are the broker in the cloud (`.railway/`): the account comes from `MQTT_USERNAME` and `MQTT_PASSWORD`, and it does not start without them.
