#pragma once
#include <cstdint>
#include <string>

namespace domisen::setup {

inline constexpr uint32_t kApplyTimeoutMs = 20000;
inline constexpr uint32_t kCloseAfterConnectedMs = 5000;

enum class ApplyState { Idle, Connecting, Connected, WifiFailed, BrokerFailed };

const char* applyStateCode(ApplyState state);
std::string applyFailureText(const std::string& code);

class ApplyTracker {
 public:
  void start(uint32_t nowMs);
  ApplyState update(uint32_t nowMs, bool wifiUp, bool brokerUp);
  ApplyState state() const { return state_; }
  bool closeDue(uint32_t nowMs) const;
  void reset() { state_ = ApplyState::Idle; }

 private:
  ApplyState state_ = ApplyState::Idle;
  uint32_t startedAt_ = 0;
  uint32_t finishedAt_ = 0;
};

}
