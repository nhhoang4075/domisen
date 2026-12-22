#pragma once
#include <shared/core/Ports.h>

namespace domisen::adapters::esp32 {

class Esp32DigitalOut : public core::DigitalOutput {
 public:
  Esp32DigitalOut(int pin, bool activeLow);
  void begin();
  void write(bool on) override;

 private:
  int pin_;
  bool activeLow_;
};

}
