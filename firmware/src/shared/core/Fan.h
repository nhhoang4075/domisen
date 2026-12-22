#pragma once
#include <shared/core/Light.h>

namespace domisen::core {

inline float fanDuty(const LightState& state, float minDuty) {
  if (!state.on) return 0.0f;
  return minDuty + (1.0f - minDuty) * static_cast<float>(state.level) / kMaxLightLevel;
}

inline bool fanNeedsKick(float currentDuty, float targetDuty) {
  return currentDuty <= 0.0f && targetDuty > 0.0f && targetDuty < 1.0f;
}

}
