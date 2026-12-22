#pragma once

namespace domisen::core {

inline bool shouldRecoverLink(unsigned long nowMs, unsigned long lastOkMs, unsigned long lastRecoverMs,
                              unsigned long afterMs) {
  return nowMs - lastOkMs >= afterMs && nowMs - lastRecoverMs >= afterMs;
}

}
