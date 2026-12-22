#pragma once
#include <shared/core/Ports.h>

namespace domisen::adapters::fake {

class FakeClimateSensor : public core::ClimateSensor {
 public:
  std::optional<core::ClimateReading> read() override {
    reads++;
    return next;
  }

  std::optional<core::ClimateReading> next;
  int reads = 0;
};

}
