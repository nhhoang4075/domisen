#include <ArduinoJson.h>
#include <shared/protocol/RainSensor.h>

namespace domisen::protocol {

std::string encodeRainSensorState(bool raining, int rainRaw) {
  JsonDocument doc;
  doc["rain_raw"] = rainRaw;
  doc["raining"] = raining;
  std::string out;
  serializeJson(doc, out);
  return out;
}

std::string encodeRainSensorUnavailable() {
  JsonDocument doc;
  doc["rain_raw"] = nullptr;
  doc["raining"] = nullptr;
  std::string out;
  serializeJson(doc, out);
  return out;
}

}  // namespace domisen::protocol
