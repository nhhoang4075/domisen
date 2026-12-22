#pragma once
#include <shared/core/Ports.h>
#include <shared/services/Device.h>

namespace domisen::services {

class SwitchDevice : public Device {
 public:
  SwitchDevice(std::string id, core::DigitalOutput& output);

  const std::string& id() const override { return id_; }
  void begin() override;
  bool tick(uint32_t nowMs) override;
  bool onCommand(const std::string& payload, std::string& error) override;
  std::string stateJson() const override;

  void setOn(bool on);
  void lockOn(std::string reason);
  void unlock();

 private:
  std::string id_;
  core::DigitalOutput& output_;
  bool on_ = false;
  bool changedByBoard_ = false;
  bool locked_ = false;
  std::string lockReason_;
};

}
