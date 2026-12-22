#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
bad=0
check() {
  if rg -n --no-heading -g '!*.md' "$2" "$1" 2>/dev/null; then echo "VIOLATION: $1 must not use: $2"; bad=1; fi
}
check src/shared/core 'Arduino\.h|WiFi|PubSubClient|ArduinoJson|<shared/(adapters_esp32|adapters_fake|services|protocol)/'
check src/shared/protocol 'Arduino\.h|WiFi|PubSubClient|<shared/(adapters_esp32|adapters_fake|services)/'
check src/shared/services 'Arduino\.h|WiFi|PubSubClient|ArduinoJson|<shared/(adapters_esp32|adapters_fake)/'
check src/shared/adapters_fake 'Arduino\.h|WiFi|PubSubClient|ArduinoJson|<shared/adapters_esp32/'
check src/shared/setup 'Arduino\.h|WiFi\.h|WiFiClient|WiFiUDP|WebServer|DNSServer|Preferences|ESPmDNS|PubSubClient|ArduinoJson|<shared/(adapters_esp32|adapters_fake|services|protocol)/'
[ $bad -eq 0 ] && echo "Pure code: no violations."
exit $bad
