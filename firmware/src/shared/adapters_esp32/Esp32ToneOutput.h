#pragma once
#include <shared/core/Ports.h>

namespace domisen::adapters::esp32 {

class Esp32ToneOutput : public core::DigitalOutput {
 public:
  Esp32ToneOutput(int pin, int channel, int toneHz);
  void begin();
  void write(bool on) override;

 private:
  void silence();

  int pin_;
  int channel_;
  int toneHz_;
  bool sounding_ = false;
};

}
