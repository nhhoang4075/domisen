#pragma once
#include <string>

namespace domisen::protocol {

std::string encodeGasState(int ppmRaw, bool alarm);
std::string encodeGasWarmup();

}
