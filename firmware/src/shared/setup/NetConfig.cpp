#include <shared/setup/NetConfig.h>

#include <algorithm>
#include <cctype>

namespace domisen::setup {

static bool validHostChar(char c) {
  const unsigned char u = static_cast<unsigned char>(c);
  return std::isalnum(u) || c == '.' || c == '-' || c == '_';
}

NetConfigError validateNetConfig(const NetConfig& config) {
  if (config.wifiSsid.empty()) return NetConfigError::SsidEmpty;
  if (config.wifiSsid.size() > kMaxSsid) return NetConfigError::SsidTooLong;
  if (!config.wifiPass.empty() && (config.wifiPass.size() < kMinWifiPass || config.wifiPass.size() > kMaxWifiPass)) {
    return NetConfigError::WifiPassLength;
  }
  if (config.host.empty()) return NetConfigError::HostEmpty;
  if (config.host.size() > kMaxHost || !std::all_of(config.host.begin(), config.host.end(), validHostChar) ||
      config.host.front() == '.' || config.host.back() == '.') {
    return NetConfigError::HostInvalid;
  }
  if (config.port == 0) return NetConfigError::PortInvalid;
  if (config.user.size() > kMaxMqttCredential) return NetConfigError::UserTooLong;
  if (config.pass.size() > kMaxMqttCredential) return NetConfigError::PassTooLong;
  if (config.user.empty() && !config.pass.empty()) return NetConfigError::PassWithoutUser;
  return NetConfigError::None;
}

const char* netConfigErrorText(NetConfigError error) {
  switch (error) {
    case NetConfigError::None: return "";
    case NetConfigError::SsidEmpty: return "Chưa chọn hoặc nhập tên WiFi.";
    case NetConfigError::SsidTooLong: return "Tên WiFi dài quá 32 ký tự.";
    case NetConfigError::WifiPassLength: return "Mật khẩu WiFi phải từ 8 đến 63 ký tự (để trống nếu WiFi không có mật khẩu).";
    case NetConfigError::HostEmpty: return "Chưa nhập địa chỉ broker.";
    case NetConfigError::HostInvalid: return "Địa chỉ broker chỉ gồm chữ, số, dấu chấm, dấu gạch ngang, ví dụ 192.168.1.5 hoặc my-device.local.";
    case NetConfigError::PortInvalid: return "Cổng broker phải là số từ 1 đến 65535.";
    case NetConfigError::UserTooLong: return "Tên đăng nhập MQTT dài quá 64 ký tự.";
    case NetConfigError::PassTooLong: return "Mật khẩu MQTT dài quá 64 ký tự.";
    case NetConfigError::PassWithoutUser: return "Có mật khẩu MQTT thì phải có tên đăng nhập MQTT.";
    case NetConfigError::MqttPassNeedsRetype: return "Đổi địa chỉ hoặc cổng broker thì phải nhập lại mật khẩu MQTT.";
  }
  return "";
}

static bool endsWithLocal(const std::string& host) {
  static const std::string kSuffix = ".local";
  if (host.size() <= kSuffix.size()) return false;
  return std::equal(kSuffix.rbegin(), kSuffix.rend(), host.rbegin(), [](char a, char b) {
    return a == std::tolower(static_cast<unsigned char>(b));
  });
}

bool isMdnsName(const std::string& host) { return endsWithLocal(host); }

std::string mdnsLabel(const std::string& host) { return endsWithLocal(host) ? host.substr(0, host.size() - 6) : host; }

NetConfig effectiveNetConfig(const std::optional<NetConfig>& saved, const NetConfig& defaults) {
  return saved && validateNetConfig(*saved) == NetConfigError::None ? *saved : defaults;
}

static std::string trim(const std::string& s) {
  size_t a = 0, b = s.size();
  while (a < b && std::isspace(static_cast<unsigned char>(s[a]))) ++a;
  while (b > a && std::isspace(static_cast<unsigned char>(s[b - 1]))) --b;
  return s.substr(a, b - a);
}

FormResult parseNetForm(const FormField& field) {
  FormResult result;
  NetConfig& c = result.config;
  c.wifiSsid = trim(field("ssid"));
  c.wifiPass = field("wifi_pass");
  c.host = trim(field("host"));
  c.user = trim(field("user"));
  c.pass = field("mqtt_pass");

  const std::string port = trim(field("port"));
  uint32_t value = 0;
  bool portOk = !port.empty() && port.size() <= 5;
  for (char ch : port) {
    if (!std::isdigit(static_cast<unsigned char>(ch))) portOk = false;
    else value = value * 10 + static_cast<uint32_t>(ch - '0');
  }
  if (!portOk || value == 0 || value > 65535) {
    c.port = 0;
    result.error = NetConfigError::PortInvalid;
    // Báo các lỗi đứng trước cổng trên trang (WiFi, broker) trước khi báo lỗi cổng.
    const NetConfigError other = validateNetConfig({c.wifiSsid, c.wifiPass, c.host, 1883, c.user, c.pass});
    if (other != NetConfigError::None) result.error = other;
    return result;
  }
  c.port = static_cast<uint16_t>(value);
  result.error = validateNetConfig(c);
  return result;
}

// Cùng một broker: cùng địa chỉ, cổng và tên đăng nhập.
static bool sameBroker(const NetConfig& a, const NetConfig& b) { return a.host == b.host && a.port == b.port && a.user == b.user; }

NetConfig mergeKeptSecrets(NetConfig submitted, const NetConfig& current) {
  if (submitted.wifiPass.empty() && submitted.wifiSsid == current.wifiSsid) submitted.wifiPass = current.wifiPass;
  // Mật khẩu MQTT chỉ được giữ khi broker không đổi: nếu không, ai vào được WiFi cấu hình chỉ cần trỏ broker sang máy của họ
  // và để trống ô mật khẩu là board tự gửi mật khẩu đã lưu cho họ.
  if (submitted.pass.empty() && !submitted.user.empty() && sameBroker(submitted, current)) submitted.pass = current.pass;
  return submitted;
}

NetConfigError checkKeptSecrets(const NetConfig& submitted, const NetConfig& current) {
  // Người dùng để trống ô mật khẩu MQTT và giữ nguyên tên đăng nhập, tức muốn giữ mật khẩu cũ, nhưng broker đã đổi nên không giữ được.
  if (submitted.pass.empty() && !current.pass.empty() && !submitted.user.empty() && submitted.user == current.user &&
      !sameBroker(submitted, current)) {
    return NetConfigError::MqttPassNeedsRetype;
  }
  return NetConfigError::None;
}

}  // namespace domisen::setup
