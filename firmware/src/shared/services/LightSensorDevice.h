#pragma once
#include <shared/core/Ports.h>
#include <shared/services/Device.h>

#include <optional>

namespace domisen::services {

class LightSensorDevice : public Device {
 public:
  struct Config {
    int darkBelowRaw;
    int brightAtOrAboveRaw;
    bool aoFallsWhenBright = false;
    uint32_t sampleMs = 1000;
    uint32_t publishMs = 10000;
    int samples = 8;
  };

  LightSensorDevice(std::string id, core::AnalogInput& input, Config config);

  const std::string& id() const override { return id_; }
  bool tick(uint32_t nowMs) override;
  bool onCommand(const std::string& payload, std::string& error) override;
  std::string stateJson() const override;

 private:
  std::string id_;
  core::AnalogInput& input_;
  Config config_;
  std::optional<uint32_t> lastSampleMs_;
  uint32_t lastPublishMs_ = 0;
  std::optional<int> lightRaw_;
  bool dark_ = false;
};

}
