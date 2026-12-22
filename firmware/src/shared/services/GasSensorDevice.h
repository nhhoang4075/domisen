#pragma once
#include <shared/core/Ports.h>
#include <shared/services/Device.h>

#include <functional>
#include <optional>

namespace domisen::services {

class GasSensorDevice : public Device {
 public:
  struct Config {
    int onRaw;
    int offRaw;
    uint32_t warmupMs = 60000;
    uint32_t sampleMs = 1000;
    uint32_t publishMs = 5000;
    int samples = 8;
  };

  GasSensorDevice(std::string id, core::AnalogInput& input, core::Clock& clock, Config config);

  const std::string& id() const override { return id_; }
  void begin() override;
  bool runsOffline() const override { return true; }
  bool tick(uint32_t nowMs) override;
  bool onCommand(const std::string& payload, std::string& error) override;
  std::string stateJson() const override;

  bool alarm() const { return alarm_; }
  void onAlarmChange(std::function<void(bool alarm)> handler) { alarmChangeHandler_ = std::move(handler); }

 private:
  std::string id_;
  core::AnalogInput& input_;
  core::Clock& clock_;
  Config config_;
  uint32_t bootMs_ = 0;
  std::optional<uint32_t> lastSampleMs_;
  uint32_t lastPublishMs_ = 0;
  std::optional<int> raw_;
  bool alarm_ = false;
  std::function<void(bool)> alarmChangeHandler_;
};

}
