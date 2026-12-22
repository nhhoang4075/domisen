// Cấu hình mạng của một board: WiFi nào, broker nào. Lõi chỉ giữ dữ liệu và luật kiểm tra, không biết nơi lưu.
#pragma once
#include <cstdint>
#include <functional>
#include <optional>
#include <string>

namespace domisen::setup {

struct NetConfig {
  std::string wifiSsid;
  std::string wifiPass;  // rỗng: WiFi không mật khẩu
  std::string host;      // IP, tên máy ("my-device.local") hoặc tên miền của broker
  uint16_t port = 1883;
  std::string user;      // rỗng: broker không đòi mật khẩu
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
};

// Giới hạn của chuẩn: tên WiFi tối đa 32 byte, mật khẩu WPA2 từ 8 đến 63 ký tự, tên máy tối đa 63 ký tự.
inline constexpr size_t kMaxSsid = 32;
inline constexpr size_t kMinWifiPass = 8;
inline constexpr size_t kMaxWifiPass = 63;
inline constexpr size_t kMaxHost = 63;
inline constexpr size_t kMaxMqttCredential = 64;

NetConfigError validateNetConfig(const NetConfig& config);

// Câu báo lỗi tiếng Việt hiện trên trang cấu hình. None thì trả chuỗi rỗng.
const char* netConfigErrorText(NetConfigError error);

// Tên dạng "my-device.local": phải dò qua mDNS vì router không biết tên này.
bool isMdnsName(const std::string& host);
// "my-device.local" thành "my-device" (tên mDNS không kèm đuôi). Tên khác thì giữ nguyên.
std::string mdnsLabel(const std::string& host);

// Cấu hình đã lưu trên board nếu có và dùng được, không thì cấu hình mặc định (domisen_config.h).
NetConfig effectiveNetConfig(const std::optional<NetConfig>& saved, const NetConfig& defaults);

// Board dùng được khi đã biết cả WiFi lẫn broker.
inline bool hasNetConfig(const NetConfig& config) { return !config.wifiSsid.empty() && !config.host.empty(); }

// Dữ liệu người dùng gửi lên từ trang cấu hình. `field` trả giá trị của một ô theo tên (rỗng nếu không có).
using FormField = std::function<std::string(const std::string& name)>;

struct FormResult {
  NetConfig config;
  NetConfigError error = NetConfigError::None;
};

// Đọc các ô ssid, wifi_pass, host, port, user, mqtt_pass; cắt khoảng trắng đầu cuối ở ssid, host, port, user; kiểm tra.
// Không cắt mật khẩu vì khoảng trắng có thể là một phần của mật khẩu.
FormResult parseNetForm(const FormField& field);

// Trang cấu hình không in mật khẩu đã lưu ra (ai vào được WiFi cấu hình cũng đọc được trang). Nên ô mật khẩu để trống nghĩa là
// "giữ mật khẩu đang dùng" nếu tên WiFi (hoặc tên đăng nhập MQTT) không đổi. Đổi tên thì mật khẩu để trống là không có mật khẩu.
NetConfig mergeKeptSecrets(NetConfig submitted, const NetConfig& current);

}  // namespace domisen::setup
