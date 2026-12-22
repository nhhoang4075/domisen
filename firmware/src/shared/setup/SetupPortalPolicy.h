#pragma once
#include <cstdint>

namespace domisen::setup {

inline constexpr uint32_t kOfflineBeforePortalMs = 60000;
inline constexpr uint32_t kButtonHoldMs = 3000;
inline constexpr uint32_t kCloseAfterWifiUpMs = 30000;
inline constexpr uint32_t kPortalMaxOpenMs = 600000;

class SetupPortalPolicy {
 public:
  struct Input {
    uint32_t nowMs;
    bool wifiUp;
    bool hasConfig;
    bool buttonDown;
  };

  bool update(const Input& in);
  void markSaved(uint32_t nowMs);
  void close(uint32_t nowMs);
  bool open() const { return open_; }

 private:
  bool started_ = false;
  bool wasUp_ = false;
  uint32_t offlineSince_ = 0;
  uint32_t upSince_ = 0;
  bool open_ = false;
  bool manual_ = false;
  uint32_t openedAt_ = 0;
  bool buttonDown_ = false;
  uint32_t buttonSince_ = 0;
};

}
