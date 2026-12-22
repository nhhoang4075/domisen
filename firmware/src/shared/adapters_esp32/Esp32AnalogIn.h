#pragma once
#include <shared/core/Ports.h>

namespace domisen::adapters::esp32 {

class Esp32AnalogIn : public core::AnalogInput {
 public:
  explicit Esp32AnalogIn(int pin);
  void begin();
  uint16_t read() override;

 private:
  int pin_;
};

}
