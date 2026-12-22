#pragma once
#include <shared/core/Hysteresis.h>

namespace domisen::core {

inline bool gasAlarm(bool previous, int raw, int onRaw, int offRaw) {
  return hysteresisAbove(previous, raw, onRaw, offRaw);
}

}
