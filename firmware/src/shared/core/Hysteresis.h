#pragma once

namespace domisen::core {

inline bool hysteresisAbove(bool previous, int value, int onAtOrAbove, int offBelow) {
  if (previous) return value >= offBelow;
  return value >= onAtOrAbove;
}

inline bool hysteresisBelow(bool previous, int value, int onBelow, int offAtOrAbove) {
  if (previous) return value < offAtOrAbove;
  return value < onBelow;
}

}
