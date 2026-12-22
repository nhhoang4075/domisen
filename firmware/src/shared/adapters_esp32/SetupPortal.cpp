#include <shared/adapters_esp32/SetupPortal.h>

#include <WiFi.h>
#include <shared/setup/SetupPage.h>

namespace domisen::adapters::esp32 {

static const uint16_t kDnsPort = 53;

SetupPortal::SetupPortal(std::string nodeName, std::string apPass, setup::NetConfigStore& store, CurrentConfig current,
                         Saved onSaved, Status status)
    : nodeName_(std::move(nodeName)),
      apPass_(std::move(apPass)),
      store_(store),
      current_(std::move(current)),
      onSaved_(std::move(onSaved)),
      status_(std::move(status)) {}

void SetupPortal::start() {
  if (running_) return;
  // AP + STA: vẫn thử nối WiFi của router trong lúc phát WiFi cấu hình, nên router tự về thì board nối lại được ngay.
  WiFi.mode(WIFI_AP_STA);
  const std::string ssid = "Domisen-" + nodeName_;
  const bool secured = apPass_.size() >= 8;
  WiFi.softAP(ssid.c_str(), secured ? apPass_.c_str() : nullptr);
  WiFi.scanNetworks(true);  // quét không chặn, trang đọc kết quả khi có

  dns_ = std::make_unique<DNSServer>();
  dns_->start(kDnsPort, "*", WiFi.softAPIP());
  server_ = std::make_unique<WebServer>(80);
  const char* headers[] = {"Origin"};
  server_->collectHeaders(headers, 1);
  server_->on("/", HTTP_GET, [this] { guarded(&SetupPortal::handleRoot); });
  server_->on("/scan", HTTP_GET, [this] { guarded(&SetupPortal::handleScan); });
  server_->on("/save", HTTP_POST, [this] { guarded(&SetupPortal::handleSave); });
  server_->on("/status", HTTP_GET, [this] { guarded(&SetupPortal::handleStatus); });
  // Điện thoại và máy tính dò "có internet không" bằng vài địa chỉ riêng; trả chuyển hướng về trang cấu hình thì chúng tự mở trang.
  server_->onNotFound([this] { guarded(&SetupPortal::redirectToRoot); });
  server_->begin();
  running_ = true;
  Serial.printf("[domisen] mở WiFi cấu hình \"%s\"%s, vào http://%s\n", ssid.c_str(), secured ? "" : " (không mật khẩu)",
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
  Serial.println("[domisen] đã tắt WiFi cấu hình");
}

void SetupPortal::loop() {
  if (!running_) return;
  dns_->processNextRequest();
  server_->handleClient();
}

// Máy chủ web nghe cả trên WiFi nhà (STA) lẫn WiFi cấu hình (AP). Chỉ phục vụ yêu cầu đến qua WiFi cấu hình: người đang ở
// cùng WiFi nhà, hay một trang web lạ trên máy trong WiFi nhà, không đổi được cấu hình lúc WiFi cấu hình đang mở.
// Nếu trình duyệt gửi Origin (mọi POST từ form đều có) thì phải đúng là trang của chính board, chặn kiểu gửi chéo từ trang khác.
bool SetupPortal::allowed() {
  const IPAddress ap = WiFi.softAPIP();
  if (server_->client().localIP() != ap) return false;
  // Thêm một lớp nữa, không dựa vào việc thư viện mạng có nhận gói gửi tới địa chỉ của giao diện khác hay không:
  // người gửi phải nằm trong dải mạng của WiFi cấu hình (192.168.4.x), tức là máy đã nối vào WiFi đó.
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
  } else if (found >= 0) {
    for (int i = 0; i < found; ++i) {
      data.networks.push_back({WiFi.SSID(i).c_str(), WiFi.RSSI(i), WiFi.encryptionType(i) != WIFI_AUTH_OPEN});
    }
  }
  server_->sendHeader("Cache-Control", "no-store");
  server_->send(200, "text/html; charset=utf-8", setup::renderSetupPage(data).c_str());
}

void SetupPortal::handleRoot() {
  // Không đưa mật khẩu đã lưu ra trang: ai vào được WiFi cấu hình cũng đọc được.
  setup::NetConfig form = current_();
  form.wifiPass.clear();
  form.pass.clear();
  // Nối thất bại thì trang "Đang nối" chuyển về đây với ?r=wifi hoặc ?r=broker. Chỉ nhận hai mã đó, không lặp lại chữ người ngoài gửi.
  sendPage(form, setup::applyFailureText(std::string(server_->arg("r").c_str())));
}

// Trang "Đang nối" hỏi mỗi giây để biết board đã nối được WiFi và broker mới chưa.
void SetupPortal::handleStatus() {
  server_->sendHeader("Cache-Control", "no-store");
  server_->send(200, "text/plain", setup::applyStateCode(status_()));
}

void SetupPortal::handleScan() {
  WiFi.scanDelete();
  WiFi.scanNetworks(true);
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
  onSaved_(merged);
}

}  // namespace domisen::adapters::esp32
