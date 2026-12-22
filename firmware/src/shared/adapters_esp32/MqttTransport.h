#pragma once
#include <PubSubClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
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
  std::string hostname;
  std::string wifiSsid;
  std::string wifiPass;
  std::string host;
  uint16_t port = 1883;
  std::string user;
  std::string pass;
  std::string willTopic;
  std::string willPayload = "offline";
  std::string setupApPass;
  int setupButtonPin = 0;
};

class MqttTransport : public core::Transport {
 public:
  explicit MqttTransport(MqttConfig config);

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
  void chooseClient();
  void updatePortal(unsigned long nowMs, bool wifiUp);
  bool resolveBroker();

  MqttConfig config_;
  setup::NetConfig netCfg_;
  NvsNetConfigStore store_;
  setup::SetupPortalPolicy policy_;
  SetupPortal portal_;
  setup::ApplyTracker apply_;
  bool mdnsStarted_ = false;
  IPAddress brokerIp_;
  WiFiClient plain_;
  WiFiClientSecure secure_;
  WiFiClient* net_ = &plain_;
  mutable PubSubClient mqtt_;
  MessageHandler messageHandler_;
  ConnectHandler connectHandler_;
  std::vector<std::string> subscriptions_;
  unsigned long lastTry_ = 0;
  unsigned long backoffMs_ = 1000;
  unsigned long lastOkMs_ = 0;
  unsigned long lastRecoverMs_ = 0;
};

}
