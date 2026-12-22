#pragma once
#include <shared/core/Ports.h>
#include <shared/services/Device.h>

#include <string>
#include <vector>

namespace domisen::services {

class Hub {
 public:
  Hub(std::string node, core::Transport& transport, core::Clock& clock, uint32_t heartbeatMs = 5000);

  void add(Device& device);
  void begin();
  void loop();

 private:
  void handleConnect();
  void handleMessage(const std::string& topic, const std::string& payload);
  void publishState(Device& device);

  std::string node_;
  core::Transport& transport_;
  core::Clock& clock_;
  uint32_t heartbeatMs_;
  uint32_t lastBeat_ = 0;
  uint32_t lastTick_ = 0;
  uint64_t uptimeMs_ = 0;
  std::vector<Device*> devices_;
};

}
