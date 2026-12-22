#include <shared/setup/SetupPortalPolicy.h>

namespace domisen::setup {

bool SetupPortalPolicy::update(const Input& in) {
  const uint32_t now = in.nowMs;
  if (!started_) {
    started_ = true;
    offlineSince_ = now;
  }
  // Phép trừ không dấu nên vẫn đúng khi millis() quay vòng.
  if (in.wifiUp && !wasUp_) upSince_ = now;
  if (!in.wifiUp && wasUp_) offlineSince_ = now;
  wasUp_ = in.wifiUp;

  if (in.buttonDown && !buttonDown_) buttonSince_ = now;
  buttonDown_ = in.buttonDown;
  const bool held = in.buttonDown && now - buttonSince_ >= kButtonHoldMs;

  if (open_) {
    if (held) {
      manual_ = true;
      openedAt_ = now;
    }
    // Chưa có cấu hình dùng được thì giữ mở: đóng lại cũng chẳng để làm gì.
    const bool timedOut = in.hasConfig && now - openedAt_ >= kPortalMaxOpenMs;
    const bool recovered = !manual_ && in.hasConfig && in.wifiUp && now - upSince_ >= kCloseAfterWifiUpMs;
    if (timedOut || recovered) {
      open_ = false;
      manual_ = false;
      offlineSince_ = now;
    }
  } else {
    const bool offlineLong = !in.wifiUp && now - offlineSince_ >= kOfflineBeforePortalMs;
    if (!in.hasConfig || offlineLong || held) {
      open_ = true;
      manual_ = held;
      openedAt_ = now;
    }
  }
  return open_;
}

void SetupPortalPolicy::markSaved(uint32_t nowMs) {
  // Giữ mở (như mở thủ công) để trang còn báo được kết quả nối. Đóng bằng close(), hoặc hết giờ nếu không ai làm gì.
  open_ = true;
  manual_ = true;
  openedAt_ = nowMs;
  offlineSince_ = nowMs;
}

void SetupPortalPolicy::close(uint32_t nowMs) {
  open_ = false;
  manual_ = false;
  offlineSince_ = nowMs;
}

}  // namespace domisen::setup
