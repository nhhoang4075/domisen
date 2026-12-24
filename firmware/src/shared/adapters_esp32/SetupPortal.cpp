#include <shared/adapters_esp32/SetupPortal.h>

#include <WiFi.h>
#include <shared/setup/SetupPage.h>

namespace domisen::adapters::esp32 {

static const uint16_t kDnsPort = 53;
static const uint32_t kStationStopMs = 100;

SetupPortal::SetupPortal(std::string nodeName, std::string apPass, setup::NetConfigStore& store, CurrentConfig current,
                         Saved onSaved, Status status, Rejoin rejoin)
    : nodeName_(std::move(nodeName)),
      apPass_(std::move(apPass)),
      store_(store),
      current_(std::move(current)),
      onSaved_(std::move(onSaved)),
      status_(std::move(status)),
      rejoin_(std::move(rejoin)) {}

void SetupPortal::start() {
  if (running_) return;
  WiFi.mode(WIFI_AP_STA);
  const std::string ssid = "Domisen-" + nodeName_;
  const bool secured = apPass_.size() >= 8;
  WiFi.softAP(ssid.c_str(), secured ? apPass_.c_str() : nullptr);
  startScan();

  dns_ = std::make_unique<DNSServer>();
  dns_->start(kDnsPort, "*", WiFi.softAPIP());
  server_ = std::make_unique<WebServer>(80);
  const char* headers[] = {"Origin"};
  server_->collectHeaders(headers, 1);
  server_->on("/", HTTP_GET, [this] { guarded(&SetupPortal::handleRoot); });
  server_->on("/scan", HTTP_GET, [this] { guarded(&SetupPortal::handleScan); });
  server_->on("/save", HTTP_POST, [this] { guarded(&SetupPortal::handleSave); });
  server_->on("/status", HTTP_GET, [this] { guarded(&SetupPortal::handleStatus); });
  server_->onNotFound([this] { guarded(&SetupPortal::redirectToRoot); });
  server_->begin();
  running_ = true;
  Serial.printf("[domisen] setup access point \"%s\"%s open, visit http://%s\n", ssid.c_str(), secured ? "" : " (no password)",
                WiFi.softAPIP().toString().c_str());
}

void SetupPortal::stop() {
  if (!running_) return;
  server_->stop();
  dns_->stop();
  server_.reset();
  dns_.reset();
  WiFi.softAPdisconnect(true);
  WiFi.mode(WIFI_STA);
  running_ = false;
  if (holdingStation_) {
    releaseStation();
    rejoin_();
  }
  Serial.println("[domisen] setup access point closed");
}

void SetupPortal::loop() {
  if (!running_) return;
  dns_->processNextRequest();
  server_->handleClient();
  if (holdingStation_ && WiFi.scanComplete() != WIFI_SCAN_RUNNING) {
    releaseStation();
    rejoin_();
  }
}

void SetupPortal::startScan() {
  if (WiFi.status() != WL_CONNECTED) {
    holdingStation_ = true;
    WiFi.setAutoReconnect(false);
    WiFi.disconnect();
    delay(kStationStopMs);
  }
  WiFi.scanDelete();
  WiFi.scanNetworks(true);
}

void SetupPortal::releaseStation() {
  holdingStation_ = false;
  WiFi.setAutoReconnect(true);
}

bool SetupPortal::allowed() {
  const IPAddress ap = WiFi.softAPIP();
  if (server_->client().localIP() != ap) return false;
  const uint32_t mask = static_cast<uint32_t>(WiFi.softAPSubnetMask());
  if ((static_cast<uint32_t>(server_->client().remoteIP()) & mask) != (static_cast<uint32_t>(ap) & mask)) return false;
  const String origin = server_->header("Origin");
  return origin.length() == 0 || origin == String("http://") + ap.toString();
}

void SetupPortal::guarded(void (SetupPortal::*handler)()) {
  if (!allowed()) {
    server_->send(403, "text/plain", "Chỉ dùng được qua WiFi cấu hình của bo mạch.");
    return;
  }
  (this->*handler)();
}

void SetupPortal::redirectToRoot() {
  server_->sendHeader("Location", String("http://") + WiFi.softAPIP().toString() + "/", true);
  server_->send(302, "text/plain", "");
}

void SetupPortal::sendPage(const setup::NetConfig& form, const std::string& error) {
  setup::SetupPageData data;
  data.nodeName = nodeName_;
  data.form = form;
  data.error = error;
  const int found = WiFi.scanComplete();
  if (found == WIFI_SCAN_RUNNING) {
    data.scanning = true;
  } else if (found == WIFI_SCAN_FAILED) {
    data.scanFailed = true;
  } else {
    for (int i = 0; i < found; ++i) {
      data.networks.push_back({WiFi.SSID(i).c_str(), WiFi.RSSI(i), WiFi.encryptionType(i) != WIFI_AUTH_OPEN});
    }
  }
  server_->sendHeader("Cache-Control", "no-store");
  server_->send(200, "text/html; charset=utf-8", setup::renderSetupPage(data).c_str());
}

void SetupPortal::handleRoot() {
  setup::NetConfig form = current_();
  form.wifiPass.clear();
  form.pass.clear();
  sendPage(form, setup::applyFailureText(std::string(server_->arg("r").c_str())));
}

void SetupPortal::handleStatus() {
  server_->sendHeader("Cache-Control", "no-store");
  server_->send(200, "text/plain", setup::applyStateCode(status_()));
}

void SetupPortal::handleScan() {
  startScan();
  server_->sendHeader("Location", "/", true);
  server_->send(302, "text/plain", "");
}

void SetupPortal::handleSave() {
  const setup::FormResult parsed =
      setup::parseNetForm([this](const std::string& name) { return std::string(server_->arg(name.c_str()).c_str()); });
  if (parsed.error != setup::NetConfigError::None) {
    setup::NetConfig form = parsed.config;
    form.wifiPass.clear();
    form.pass.clear();
    sendPage(form, setup::netConfigErrorText(parsed.error));
    return;
  }
  const setup::NetConfigError keptError = setup::checkKeptSecrets(parsed.config, current_());
  if (keptError != setup::NetConfigError::None) {
    setup::NetConfig form = parsed.config;
    form.wifiPass.clear();
    form.pass.clear();
    sendPage(form, setup::netConfigErrorText(keptError));
    return;
  }
  const setup::NetConfig merged = setup::mergeKeptSecrets(parsed.config, current_());
  const setup::NetConfigError error = setup::validateNetConfig(merged);
  if (error != setup::NetConfigError::None) {
    sendPage(parsed.config, setup::netConfigErrorText(error));
    return;
  }
  if (!store_.save(merged)) {
    sendPage(parsed.config, "Không ghi được vào bộ nhớ của bo mạch, thử lại.");
    return;
  }
  server_->sendHeader("Cache-Control", "no-store");
  server_->send(200, "text/html; charset=utf-8", setup::renderApplyPage(nodeName_).c_str());
  releaseStation();
  onSaved_(merged);
}

}
