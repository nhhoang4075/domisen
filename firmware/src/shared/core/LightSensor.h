#pragma once
#include <shared/core/Hysteresis.h>

namespace domisen::core {

constexpr int kAdcMax = 4095;

inline int normalizeLight(int raw, bool aoFallsWhenBright) {
  const int clamped = raw < 0 ? 0 : (raw > kAdcMax ? kAdcMax : raw);
  return aoFallsWhenBright ? kAdcMax - clamped : clamped;
}

inline bool lightIsDark(bool previous, int lightRaw, int darkBelow, int brightAtOrAbove) {
  return hysteresisBelow(previous, lightRaw, darkBelow, brightAtOrAbove);
}

}
