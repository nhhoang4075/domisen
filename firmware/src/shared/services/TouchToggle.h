#pragma once
#include <shared/services/BinarySensorDevice.h>
#include <shared/services/DimmableLight.h>

namespace domisen::services {

class TouchToggle {
 public:
  TouchToggle(BinarySensorDevice& button, DimmableLight& light);
  void begin();

 private:
  BinarySensorDevice& button_;
  DimmableLight& light_;
};

}
