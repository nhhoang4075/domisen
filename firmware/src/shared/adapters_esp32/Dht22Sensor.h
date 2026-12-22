#pragma once
#include <DHT.h>
#include <shared/core/Ports.h>

namespace domisen::adapters::esp32 {

class Dht22Sensor : public core::ClimateSensor {
 public:
  explicit Dht22Sensor(int pin);
  void begin();
  std::optional<core::ClimateReading> read() override;

 private:
  DHT dht_;
};

}
