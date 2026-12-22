#pragma once
#include <shared/services/GasSensorDevice.h>
#include <shared/services/SwitchDevice.h>

namespace domisen::services {

class GasSafety {
 public:
  GasSafety(GasSensorDevice& gas, SwitchDevice& buzzer, SwitchDevice& exhaustFan);
  void begin();

 private:
  void onAlarmChange(bool alarm);

  GasSensorDevice& gas_;
  SwitchDevice& buzzer_;
  SwitchDevice& exhaustFan_;
};

}
