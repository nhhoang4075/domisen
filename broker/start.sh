#!/bin/sh
set -eu
: "${MQTT_USERNAME:?set MQTT_USERNAME}"
: "${MQTT_PASSWORD:?set MQTT_PASSWORD}"
mosquitto_passwd -b -c /tmp/passwd "$MQTT_USERNAME" "$MQTT_PASSWORD"
chown mosquitto:mosquitto /tmp/passwd
chmod 600 /tmp/passwd
exec mosquitto -c /mosquitto/config/mosquitto.conf
