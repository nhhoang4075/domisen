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
  using Rejoin = std::function<void()>;

  SetupPortal(std::string nodeName, std::string apPass, setup::NetConfigStore& store, CurrentConfig current, Saved onSaved,
              Status status, Rejoin rejoin);

  void start();
  void stop();
  bool running() const { return running_; }
  void loop();
  bool holdsStation() const { return holdingStation_; }

 private:
  void startScan();
  void releaseStation();
  void handleRoot();
  void handleScan();
  void handleSave();
  void handleStatus();
  void redirectToRoot();
  bool allowed();
  void guarded(void (SetupPortal::*handler)());
  void sendPage(const setup::NetConfig& form, const std::string& error);

  std::string nodeName_;
  std::string apPass_;
  setup::NetConfigStore& store_;
  CurrentConfig current_;
  Saved onSaved_;
  Status status_;
  Rejoin rejoin_;
  std::unique_ptr<WebServer> server_;
  std::unique_ptr<DNSServer> dns_;
  bool running_ = false;
  bool holdingStation_ = false;
};

}
