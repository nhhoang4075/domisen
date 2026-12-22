#pragma once
#include <string>

namespace domisen::protocol {

std::string encodeClimateState(float temp, float humidity);
std::string encodeClimateUnavailable();

}
