#!/bin/sh
set -eu
: "${MQTT_USERNAME:?set MQTT_USERNAME}"
: "${MQTT_PASSWORD:?set MQTT_PASSWORD}"
mosquitto_passwd -b -c /tmp/passwd "$MQTT_USERNAME" "$MQTT_PASSWORD"
cp /mosquitto/config/mosquitto.conf /tmp/mosquitto.conf
files=/tmp/passwd
if [ -n "${MQTT_TLS_CERT:-}" ] && [ -n "${MQTT_TLS_KEY:-}" ]; then
  printf '%s' "$MQTT_TLS_CERT" | base64 -d > /tmp/server.pem
  printf '%s' "$MQTT_TLS_KEY" | base64 -d > /tmp/server-key.pem
  printf '\nlistener 8883\ncertfile /tmp/server.pem\nkeyfile /tmp/server-key.pem\n' >> /tmp/mosquitto.conf
  files="$files /tmp/server.pem /tmp/server-key.pem"
fi
chown mosquitto:mosquitto $files
chmod 600 $files
exec mosquitto -c /tmp/mosquitto.conf
