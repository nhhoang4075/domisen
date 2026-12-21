// Cảm biến mưa đọc chân AO: lấy mẫu trung bình, cờ raining có trễ hai ngưỡng và phải giữ ổn định một lúc mới đổi.
// AO giảm khi tấm ướt hơn. Không nhận lệnh. Hub gửi state khi tick() trả true: lúc raining đổi và theo chu kỳ.
#pragma once
#include <shared/core/Ports.h>
#include <shared/services/Device.h>

#include <optional>

namespace domisen::services {

class RainSensorDevice : public Device {
 public:
  struct Config {
    int wetBelowRaw;          // raining bật khi rain_raw < wetBelowRaw
    int dryAtOrAboveRaw;      // raining tắt khi rain_raw >= dryAtOrAboveRaw (phải >= wetBelowRaw)
    uint32_t sampleMs = 250;  // chu kỳ lấy mẫu
    uint32_t confirmMs = 1000;  // thay đổi phải giữ ổn định chừng này mới đổi raining
    uint32_t publishMs = 10000;  // chu kỳ gửi state khi raining không đổi
    int samples = 8;          // số mẫu đọc liên tiếp lấy trung bình
  };

  RainSensorDevice(std::string id, core::AnalogInput& input, Config config);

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
  std::optional<int> rainRaw_;  // chưa có: chưa đọc lần nào
  bool raining_ = false;
  std::optional<uint32_t> pendingSinceMs_;  // đang chờ xác nhận một thay đổi của raining
};

}  // namespace domisen::services
