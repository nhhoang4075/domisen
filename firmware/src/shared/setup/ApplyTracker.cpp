#include <shared/setup/ApplyTracker.h>

namespace domisen::setup {

const char* applyStateCode(ApplyState state) {
  switch (state) {
    case ApplyState::Connecting: return "connecting";
    case ApplyState::Connected: return "ok";
    case ApplyState::WifiFailed: return "wifi";
    case ApplyState::BrokerFailed: return "broker";
    default: return "idle";
  }
}

std::string applyFailureText(const std::string& code) {
  if (code == "wifi") return "Không nối được WiFi, kiểm tra tên và mật khẩu.";
  if (code == "broker") return "Nối được WiFi nhưng không nối được broker, kiểm tra địa chỉ, cổng, tên đăng nhập và mật khẩu.";
  return "";
}

void ApplyTracker::start(uint32_t nowMs) {
  state_ = ApplyState::Connecting;
  startedAt_ = nowMs;
}

ApplyState ApplyTracker::update(uint32_t nowMs, bool wifiUp, bool brokerUp) {
  if (state_ != ApplyState::Connecting) return state_;
  if (wifiUp && brokerUp) {
    state_ = ApplyState::Connected;
    finishedAt_ = nowMs;
  } else if (nowMs - startedAt_ >= kApplyTimeoutMs) {  // phép trừ không dấu nên vẫn đúng khi millis() quay vòng
    state_ = wifiUp ? ApplyState::BrokerFailed : ApplyState::WifiFailed;
  }
  return state_;
}

bool ApplyTracker::closeDue(uint32_t nowMs) const {
  return state_ == ApplyState::Connected && nowMs - finishedAt_ >= kCloseAfterConnectedMs;
}

}  // namespace domisen::setup
