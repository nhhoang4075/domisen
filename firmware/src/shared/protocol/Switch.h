#pragma once
#include <string>

namespace domisen::protocol {

bool decodeSwitchCommand(const std::string& payload, bool& on, std::string& error);
std::string encodeSwitchState(bool on);

}
