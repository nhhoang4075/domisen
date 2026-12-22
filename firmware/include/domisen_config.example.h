// Copy this file to domisen_config.h and fill in your own values.
// domisen_config.h is listed in .gitignore and is never committed.
#pragma once

#define WIFI_SSID "your-wifi-name"
#define WIFI_PASS "your-wifi-password"

// IP of the machine running Mosquitto (macOS: ipconfig getifaddr en0, Windows: ipconfig)
#define MQTT_HOST "192.168.1.239"
#define MQTT_PORT 1883
// Leave empty if the broker has no password
#define MQTT_USER ""
#define MQTT_PASS ""

// Password of the board's setup WiFi (Domisen-guard, Domisen-comfort), at least 8 characters.
#define SETUP_AP_PASS "your-setup-password"
