#pragma once
#include <shared/core/Ports.h>
#include <shared/services/Device.h>

#include <cstddef>
#include <string>
#include <vector>

namespace domisen::services {

struct PositionOption {
  std::string name;
  float angle;
};

class PositionDevice : public Device {
 public:
  PositionDevice(std::string id, core::PwmOutput& pwm, std::vector<PositionOption> positions);

  const std::string& id() const override { return id_; }
  void begin() override;
  bool onCommand(const std::string& payload, std::string& error) override;
  std::string stateJson() const override;

 private:
  void moveTo(std::size_t index);

  std::string id_;
  core::PwmOutput& pwm_;
  std::vector<PositionOption> positions_;
  std::size_t current_ = 0;
};

}
