#pragma once
#include <algorithm>
#include <cmath>
#include <optional>

namespace domisen::core {

constexpr int kMaxLightLevel = 100;
constexpr float kLightGamma = 2.2f;

struct LightState {
  bool on = false;
  int level = kMaxLightLevel;
};

inline LightState applyLightCommand(LightState state, std::optional<bool> on, std::optional<int> level) {
  if (level) {
    int v = std::clamp(*level, 0, kMaxLightLevel);
    if (v == 0) {
      state.on = false;
    } else {
      state.level = v;
      if (!on) state.on = true;
    }
  }
  if (on) state.on = *on;
  return state;
}

inline float lightDuty(const LightState& state) {
  if (!state.on) return 0.0f;
  return std::pow(static_cast<float>(state.level) / kMaxLightLevel, kLightGamma);
}

}
