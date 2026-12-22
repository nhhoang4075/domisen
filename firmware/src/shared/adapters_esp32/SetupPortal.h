// WiFi cấu hình của board (captive portal): phát WiFi riêng, trả trang cấu hình, bắt mọi tên miền về trang này.
#pragma once
#include <DNSServer.h>
#include <WebServer.h>
#include <shared/setup/ApplyTracker.h>
#include <shared/setup/NetConfig.h>
#include <shared/setup/NetConfigStore.h>

#include <functional>
#include <memory>
#include <string>

namespace domisen::adapters::esp32 {

class SetupPortal {
 public:
  using CurrentConfig = std::function<setup::NetConfig()>;
  using Saved = std::function<void(const setup::NetConfig&)>;
  using Status = std::function<setup::ApplyState()>;

  // nodeName: "guard" hoặc "comfort". apPass: mật khẩu WiFi cấu hình, tối thiểu 8 ký tự (ngắn hơn thì WiFi cấu hình mở, không mật khẩu).
  SetupPortal(std::string nodeName, std::string apPass, setup::NetConfigStore& store, CurrentConfig current, Saved onSaved,
              Status status);

  void start();
  void stop();
  bool running() const { return running_; }
  void loop();

 private:
  void handleRoot();
  void handleScan();
  void handleSave();
  void handleStatus();
  void redirectToRoot();
  bool allowed();                                  // yêu cầu có đi vào qua WiFi cấu hình, đúng nguồn không
  void guarded(void (SetupPortal::*handler)());    // chạy handler nếu được phép, không thì trả 403
  void sendPage(const setup::NetConfig& form, const std::string& error);

  std::string nodeName_;
  std::string apPass_;
  setup::NetConfigStore& store_;
  CurrentConfig current_;
  Saved onSaved_;
  Status status_;
  std::unique_ptr<WebServer> server_;
  std::unique_ptr<DNSServer> dns_;
  bool running_ = false;
};

}  // namespace domisen::adapters::esp32
