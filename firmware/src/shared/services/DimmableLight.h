#pragma once
#include <shared/core/Light.h>
#include <shared/core/Ports.h>
#include <shared/services/Device.h>

namespace domisen::services {

class DimmableLight : public Device {
 public:
  DimmableLight(std::string id, core::PwmOutput& pwm);

  const std::string& id() const override { return id_; }
  void begin() override;
  bool onCommand(const std::string& payload, std::string& error) override;
  std::string stateJson() const override;
  bool tick(uint32_t nowMs) override;
  bool runsOffline() const override { return true; }

  bool isOn() const { return state_.on; }
  void setOn(bool on);

 private:
  std::string id_;
  core::PwmOutput& pwm_;
  core::LightState state_;
  bool changedByBoard_ = false;
};

}
