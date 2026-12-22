#include <shared/adapters_esp32/NvsNetConfigStore.h>

#include <Preferences.h>

namespace domisen::adapters::esp32 {

static const char* kNamespace = "domisen-net";

std::optional<setup::NetConfig> NvsNetConfigStore::load() {
  Preferences prefs;
  if (!prefs.begin(kNamespace, true)) return std::nullopt;
  std::optional<setup::NetConfig> result;
  if (prefs.isKey("ssid")) {
    setup::NetConfig c;
    c.wifiSsid = prefs.getString("ssid", "").c_str();
    c.wifiPass = prefs.getString("wpass", "").c_str();
    c.host = prefs.getString("host", "").c_str();
    c.port = prefs.getUShort("port", 1883);
    c.user = prefs.getString("user", "").c_str();
    c.pass = prefs.getString("mpass", "").c_str();
    result = c;
  }
  prefs.end();
  return result;
}

bool NvsNetConfigStore::save(const setup::NetConfig& c) {
  Preferences prefs;
  if (!prefs.begin(kNamespace, false)) return false;
  prefs.remove("ssid");
  // Ghi "ssid" cuối cùng: load() coi có khóa này là đã lưu đủ, nên mất điện giữa chừng không để lại bản dở dang.
  const bool ok = prefs.putString("wpass", c.wifiPass.c_str()) == c.wifiPass.size() &&
                  prefs.putString("host", c.host.c_str()) == c.host.size() && prefs.putUShort("port", c.port) == 2 &&
                  prefs.putString("user", c.user.c_str()) == c.user.size() &&
                  prefs.putString("mpass", c.pass.c_str()) == c.pass.size() &&
                  prefs.putString("ssid", c.wifiSsid.c_str()) == c.wifiSsid.size();
  prefs.end();
  return ok;
}

void NvsNetConfigStore::clear() {
  Preferences prefs;
  if (!prefs.begin(kNamespace, false)) return;
  prefs.clear();
  prefs.end();
}

}  // namespace domisen::adapters::esp32
