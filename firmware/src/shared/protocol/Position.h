#pragma once
#include <string>
#include <vector>

namespace domisen::protocol {

bool decodePositionCommand(const std::string& payload, const std::vector<std::string>& names, std::string& position,
                           std::string& error);
std::string encodePositionState(const std::string& position);

}
