#include <shared/adapters_esp32/MqttTransport.h>

#include <ESPmDNS.h>

#include <algorithm>

#include <shared/core/LinkRecovery.h>

namespace domisen::adapters::esp32 {

// Thời gian chặn tối đa mỗi lần thử nối broker (docs/architecture.md, mục "Nối broker không chặn lâu"). Trong lúc chặn,
// hub.loop() không chạy nên mọi thiết bị, kể cả quy tắc an toàn gas, không được tick.
// Mặc định của thư viện là 3 giây (nối TCP) và 15 giây (chờ CONNACK). LAN chỉ cần vài mili giây nên 1 giây và 2 giây là dư.
static const int32_t kBrokerConnectTimeoutMs = 1000;
static const uint16_t kBrokerReplyTimeoutSec = 2;
// Mất kết nối broker quá lâu thì nối lại WiFi từ đầu. Không khởi động lại cả board: guard giữ quy tắc an toàn gas chạy
// ngoại tuyến, khởi động lại sẽ mất 60 giây làm nóng cảm biến.
static const unsigned long kLinkRecoverAfterMs = 30000;

// Chờ trả lời mDNS khi dò tên broker dạng my-device.local. Cùng bậc với thời gian chờ nối TCP ở trên.
static const uint32_t kMdnsQueryTimeoutMs = 1000;

static setup::NetConfig defaultNetConfig(const MqttConfig& c) {
  return {c.wifiSsid, c.wifiPass, c.host, c.port, c.user, c.pass};
}

MqttTransport::MqttTransport(MqttConfig config)
    : config_(std::move(config)),
      portal_(
          config_.clientId, config_.setupApPass, store_, [this] { return netCfg_; },
          [this](const setup::NetConfig& saved) {
            applyConfig(saved);
            apply_.start(millis());
            policy_.markSaved(millis());
          },
          [this] { return apply_.state(); }),
      mqtt_(net_) {
  netCfg_ = defaultNetConfig(config_);
}

void MqttTransport::begin() {
  netCfg_ = setup::effectiveNetConfig(store_.load(), defaultNetConfig(config_));
  if (config_.setupButtonPin >= 0) pinMode(config_.setupButtonPin, INPUT_PULLUP);
  WiFi.setHostname(config_.hostname.c_str());
  WiFi.setAutoReconnect(true);
  if (setup::hasNetConfig(netCfg_)) {
    startWifi();
  } else {
    WiFi.mode(WIFI_STA);
    Serial.println("[domisen] chưa có WiFi hoặc broker, mở WiFi cấu hình.");
  }
  lastOkMs_ = millis();
  lastRecoverMs_ = lastOkMs_;

  mqtt_.setBufferSize(512);
  mqtt_.setSocketTimeout(kBrokerReplyTimeoutSec);
  mqtt_.setCallback([this](char* topic, uint8_t* data, unsigned int len) {
    if (messageHandler_) messageHandler_(topic, std::string(reinterpret_cast<char*>(data), len));
  });
}

void MqttTransport::startWifi() {
  if (WiFi.getMode() != WIFI_AP_STA) WiFi.mode(WIFI_STA);
  WiFi.begin(netCfg_.wifiSsid.c_str(), netCfg_.wifiPass.c_str());
  mdnsStarted_ = false;
  brokerIp_ = IPAddress();
  mqtt_.setServer(netCfg_.host.c_str(), netCfg_.port);
}

// Áp cấu hình mới ngay, không khởi động lại: board giữ nguyên trạng thái thiết bị, và guard không phải làm nóng lại cảm biến gas.
void MqttTransport::applyConfig(const setup::NetConfig& config) {
  netCfg_ = config;
  // disconnect() là ngắt lịch sự nên broker bỏ luôn last will: không tự báo thì server cứ tưởng board còn chạy, kể cả khi
  // cấu hình mới sai và board không bao giờ nối lại được.
  if (mqtt_.connected()) mqtt_.publish(config_.willTopic.c_str(), config_.willPayload.c_str(), true);
  mqtt_.disconnect();
  net_.stop();
  WiFi.disconnect();
  startWifi();
  backoffMs_ = 1000;
  lastOkMs_ = millis();
  lastRecoverMs_ = lastOkMs_;
  Serial.printf("[%s] đã lưu cấu hình mới, nối WiFi \"%s\" và broker %s:%u\n", config_.clientId.c_str(),
                config.wifiSsid.c_str(), config.host.c_str(), config.port);
}

// Broker là tên dạng my-device.local thì router không biết tên này, phải dò qua mDNS. Dò lại mỗi lần thử nối, vì IP máy có thể đã đổi.
bool MqttTransport::resolveBroker() {
  if (!setup::isMdnsName(netCfg_.host)) return true;
  if (!mdnsStarted_) mdnsStarted_ = MDNS.begin(config_.hostname.c_str());
  if (!mdnsStarted_) return false;
  const IPAddress ip = MDNS.queryHost(setup::mdnsLabel(netCfg_.host).c_str(), kMdnsQueryTimeoutMs);
  if (ip == IPAddress()) return false;
  if (ip != brokerIp_) {
    brokerIp_ = ip;
    Serial.printf("[%s] %s là %s\n", config_.clientId.c_str(), netCfg_.host.c_str(), ip.toString().c_str());
  }
  mqtt_.setServer(ip, netCfg_.port);
  return true;
}

bool MqttTransport::connectBroker() {
  if (!resolveBroker()) return false;
  // Nối TCP trước với thời gian chờ ngắn: PubSubClient::connect thấy TCP đã nối thì bỏ qua bước nối TCP (mặc định chờ 3 giây).
  const bool viaMdns = setup::isMdnsName(netCfg_.host);
  if (!net_.connected()) {
    const bool tcp = viaMdns ? net_.connect(brokerIp_, netCfg_.port, kBrokerConnectTimeoutMs)
                             : net_.connect(netCfg_.host.c_str(), netCfg_.port, kBrokerConnectTimeoutMs);
    if (!tcp) return false;
  }
  const char* user = netCfg_.user.empty() ? nullptr : netCfg_.user.c_str();
  const char* pass = netCfg_.user.empty() ? nullptr : netCfg_.pass.c_str();
  if (!mqtt_.connect(config_.clientId.c_str(), user, pass, config_.willTopic.c_str(), 1, true,
                     config_.willPayload.c_str())) {
    return false;
  }
  for (const std::string& topic : subscriptions_) mqtt_.subscribe(topic.c_str());
  if (connectHandler_) connectHandler_();
  return true;
}

void MqttTransport::recoverLink(unsigned long nowMs) {
  Serial.printf("[%s] mất kết nối quá %lu giây, nối lại WiFi từ đầu\n", config_.clientId.c_str(),
                (nowMs - lastOkMs_) / 1000);
  mqtt_.disconnect();
  net_.stop();
  WiFi.disconnect();
  startWifi();
  backoffMs_ = 1000;
  lastRecoverMs_ = nowMs;
}

// Mở hoặc đóng WiFi cấu hình theo luật (setup/SetupPortalPolicy). Chạy mỗi vòng loop, nhẹ: chỉ đọc nút và so thời gian.
void MqttTransport::updatePortal(unsigned long nowMs, bool wifiUp) {
  const bool button = config_.setupButtonPin >= 0 && digitalRead(config_.setupButtonPin) == LOW;
  // Lưu xong thì WiFi cấu hình ở lại để trang báo kết quả nối. Nối được rồi chờ vài giây cho trang kịp hiện, sau đó mới đóng.
  apply_.update(static_cast<uint32_t>(nowMs), wifiUp, mqtt_.connected());
  if (apply_.closeDue(static_cast<uint32_t>(nowMs))) {
    policy_.close(static_cast<uint32_t>(nowMs));
    apply_.reset();
  }
  const bool wantOpen = policy_.update({static_cast<uint32_t>(nowMs), wifiUp, setup::hasNetConfig(netCfg_), button});
  if (wantOpen && !portal_.running()) {
    portal_.start();
  } else if (!wantOpen && portal_.running()) {
    portal_.stop();
  }
  portal_.loop();
}

void MqttTransport::loop() {
  const unsigned long nowMs = millis();
  const bool wifiUp = WiFi.status() == WL_CONNECTED;
  updatePortal(nowMs, wifiUp);
  if (!setup::hasNetConfig(netCfg_)) return;  // chưa có cấu hình: chỉ phục vụ trang cấu hình
  if (wifiUp && mqtt_.connected()) {
    lastOkMs_ = nowMs;
    backoffMs_ = 1000;
    mqtt_.loop();
    return;
  }
  if (core::shouldRecoverLink(nowMs, lastOkMs_, lastRecoverMs_, kLinkRecoverAfterMs)) {
    recoverLink(nowMs);
    return;
  }
  if (!wifiUp) return;
  if (millis() - lastTry_ < backoffMs_) return;
  lastTry_ = millis();
  const bool ok = connectBroker();
  const unsigned long tookMs = millis() - lastTry_;  // thời gian vòng loop() bị chặn lần này
  if (ok) {
    Serial.printf("[%s] đã nối broker %s (mất %lu ms)\n", config_.clientId.c_str(), netCfg_.host.c_str(), tookMs);
  } else {
    backoffMs_ = std::min<unsigned long>(backoffMs_ * 2, 15000);
    Serial.printf("[%s] chưa nối được broker (mã %d, chặn %lu ms), thử lại sau %lu ms\n", config_.clientId.c_str(),
                  mqtt_.state(), tookMs, backoffMs_);
  }
}

bool MqttTransport::publish(const std::string& topic, const std::string& payload, bool retain) {
  return mqtt_.connected() && mqtt_.publish(topic.c_str(), payload.c_str(), retain);
}

void MqttTransport::subscribe(const std::string& topic) {
  if (std::find(subscriptions_.begin(), subscriptions_.end(), topic) == subscriptions_.end()) {
    subscriptions_.push_back(topic);
  }
  if (mqtt_.connected()) mqtt_.subscribe(topic.c_str());
}

bool MqttTransport::connected() const { return mqtt_.connected(); }

}  // namespace domisen::adapters::esp32
