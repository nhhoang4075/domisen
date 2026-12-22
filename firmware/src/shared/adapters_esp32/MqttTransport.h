// Transport thật: WiFi + MQTT (PubSubClient). Tự nối lại WiFi và broker, đăng ký lại topic sau mỗi lần nối lại.
#pragma once
#include <PubSubClient.h>
#include <WiFi.h>
#include <shared/adapters_esp32/NvsNetConfigStore.h>
#include <shared/adapters_esp32/SetupPortal.h>
#include <shared/core/Ports.h>
#include <shared/setup/ApplyTracker.h>
#include <shared/setup/SetupPortalPolicy.h>

#include <string>
#include <vector>

namespace domisen::adapters::esp32 {

struct MqttConfig {
  std::string clientId;
  std::string hostname;    // tên hiện trên router
  std::string wifiSsid;
  std::string wifiPass;
  std::string host;        // IP hoặc tên miền broker
  uint16_t port = 1883;
  std::string user;        // để trống nếu broker không đòi mật khẩu
  std::string pass;
  std::string willTopic;   // broker tự gửi khi board mất kết nối
  std::string willPayload = "offline";
  // Cấu hình mạng người dùng nhập qua WiFi cấu hình (lưu trong flash) được ưu tiên hơn wifi*, host, port, user, pass ở trên.
  std::string setupApPass;     // mật khẩu WiFi cấu hình, từ 8 ký tự; ngắn hơn thì WiFi cấu hình mở
  int setupButtonPin = 0;      // giữ nút này 3 giây để mở WiFi cấu hình (GPIO0 là nút BOOT của board), -1 là không dùng
};

class MqttTransport : public core::Transport {
 public:
  explicit MqttTransport(MqttConfig config);

  // Thiếu WiFi hoặc broker (cả trong flash lẫn mặc định) thì mở WiFi cấu hình ngay, không dừng.
  void begin();
  void loop();

  bool publish(const std::string& topic, const std::string& payload, bool retain) override;
  void subscribe(const std::string& topic) override;
  bool connected() const override;
  void onMessage(MessageHandler handler) override { messageHandler_ = std::move(handler); }
  void onConnect(ConnectHandler handler) override { connectHandler_ = std::move(handler); }

 private:
  bool connectBroker();
  void recoverLink(unsigned long nowMs);
  void applyConfig(const setup::NetConfig& config);
  void startWifi();
  void updatePortal(unsigned long nowMs, bool wifiUp);
  bool resolveBroker();

  MqttConfig config_;
  setup::NetConfig netCfg_;  // cấu hình mạng đang dùng
  NvsNetConfigStore store_;
  setup::SetupPortalPolicy policy_;
  SetupPortal portal_;
  setup::ApplyTracker apply_;    // kết quả nối WiFi và broker sau khi người dùng lưu cấu hình
  bool mdnsStarted_ = false;
  IPAddress brokerIp_;           // địa chỉ đã dò được khi broker là tên .local
  WiFiClient net_;
  mutable PubSubClient mqtt_;
  MessageHandler messageHandler_;
  ConnectHandler connectHandler_;
  std::vector<std::string> subscriptions_;
  unsigned long lastTry_ = 0;
  unsigned long backoffMs_ = 1000;  // tăng dần tới 15 giây
  unsigned long lastOkMs_ = 0;       // lần cuối WiFi và broker cùng nối được
  unsigned long lastRecoverMs_ = 0;  // lần cuối đã thử nối lại WiFi
};

}  // namespace domisen::adapters::esp32
