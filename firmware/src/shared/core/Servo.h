#pragma once
#include <algorithm>

namespace domisen::core {

constexpr float kServoPeriodMs = 20.0f;
constexpr float kServoMinPulseMs = 0.5f;
constexpr float kServoSpanMs = 1.9f;
constexpr float kServoMaxAngle = 180.0f;

inline float servoDuty(float angleDeg) {
  const float angle = std::clamp(angleDeg, 0.0f, kServoMaxAngle);
  const float pulseMs = kServoMinPulseMs + kServoSpanMs * angle / kServoMaxAngle;
  return pulseMs / kServoPeriodMs;
}

}
