#pragma once
#include <string>

namespace domisen::protocol {

std::string encodeRainSensorState(bool raining, int rainRaw);
std::string encodeRainSensorUnavailable();

}
