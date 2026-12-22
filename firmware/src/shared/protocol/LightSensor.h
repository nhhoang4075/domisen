#pragma once
#include <string>

namespace domisen::protocol {

std::string encodeLightSensorState(int lightRaw, bool dark);
std::string encodeLightSensorUnavailable();

}
