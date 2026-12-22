#pragma once
#include <cstdint>
#include <functional>
#include <optional>
#include <string>

namespace domisen::setup {

struct NetConfig {
  std::string wifiSsid;
  std::string wifiPass;
  std::string host;
  uint16_t port = 1883;
  std::string user;
  std::string pass;
};

enum class NetConfigError {
  None,
  SsidEmpty,
  SsidTooLong,
  WifiPassLength,
  HostEmpty,
  HostInvalid,
  PortInvalid,
  UserTooLong,
  PassTooLong,
  PassWithoutUser,
  MqttPassNeedsRetype,
};

inline constexpr size_t kMaxSsid = 32;
inline constexpr size_t kMinWifiPass = 8;
inline constexpr size_t kMaxWifiPass = 63;
inline constexpr size_t kMaxHost = 63;
inline constexpr size_t kMaxMqttCredential = 64;

NetConfigError validateNetConfig(const NetConfig& config);

const char* netConfigErrorText(NetConfigError error);

bool isMdnsName(const std::string& host);
std::string mdnsLabel(const std::string& host);
bool needsTls(const std::string& host);

NetConfig effectiveNetConfig(const std::optional<NetConfig>& saved, const NetConfig& defaults);

inline bool hasNetConfig(const NetConfig& config) { return !config.wifiSsid.empty() && !config.host.empty(); }

using FormField = std::function<std::string(const std::string& name)>;

struct FormResult {
  NetConfig config;
  NetConfigError error = NetConfigError::None;
};

FormResult parseNetForm(const FormField& field);

NetConfig mergeKeptSecrets(NetConfig submitted, const NetConfig& current);
NetConfigError checkKeptSecrets(const NetConfig& submitted, const NetConfig& current);

}
