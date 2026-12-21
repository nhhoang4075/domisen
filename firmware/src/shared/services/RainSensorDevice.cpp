#include <algorithm>
#include <shared/core/Hysteresis.h>
#include <shared/protocol/RainSensor.h>
#include <shared/services/RainSensorDevice.h>

namespace domisen::services {

RainSensorDevice::RainSensorDevice(std::string id, core::AnalogInput& input, Config config)
    : id_(std::move(id)), input_(input), config_(config) {
  // Ngưỡng tắt thấp hơn ngưỡng bật thì mất độ trễ và raining có thể kẹt bật: ép về bằng ngưỡng bật.
  config_.dryAtOrAboveRaw = std::max(config_.dryAtOrAboveRaw, config_.wetBelowRaw);
  config_.samples = std::max(config_.samples, 1);
}

bool RainSensorDevice::tick(uint32_t nowMs) {
  if (lastSampleMs_ && nowMs - *lastSampleMs_ < config_.sampleMs) return false;
  lastSampleMs_ = nowMs;

  uint32_t sum = 0;
  for (int index = 0; index < config_.samples; ++index) sum += input_.read();
  const bool firstReading = !rainRaw_.has_value();
  rainRaw_ = static_cast<int>(sum / static_cast<uint32_t>(config_.samples));

  const bool previous = raining_;
  const bool wanted = core::hysteresisBelow(raining_, *rainRaw_, config_.wetBelowRaw, config_.dryAtOrAboveRaw);
  if (firstReading) {
    raining_ = wanted;  // lần đọc đầu là trạng thái hiện tại, không phải một thay đổi cần xác nhận
    pendingSinceMs_.reset();
  } else if (wanted == raining_) {
    pendingSinceMs_.reset();
  } else {
    if (!pendingSinceMs_) pendingSinceMs_ = nowMs;
    if (nowMs - *pendingSinceMs_ >= config_.confirmMs) {
      raining_ = wanted;
      pendingSinceMs_.reset();
    }
  }

  if (firstReading || raining_ != previous || nowMs - lastPublishMs_ >= config_.publishMs) {
    lastPublishMs_ = nowMs;
    return true;
  }
  return false;
}

bool RainSensorDevice::onCommand(const std::string&, std::string& error) {
  error = "cảm biến chỉ đọc, không nhận lệnh";
  return false;
}

std::string RainSensorDevice::stateJson() const {
  if (!rainRaw_) return protocol::encodeRainSensorUnavailable();
  return protocol::encodeRainSensorState(raining_, *rainRaw_);
}

}  // namespace domisen::services
