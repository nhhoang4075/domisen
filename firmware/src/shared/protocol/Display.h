#pragma once
#include <string>

namespace domisen::protocol {

bool decodeDisplayCommand(const std::string& payload, std::string& text, std::string& error);
std::string encodeDisplayState(const std::string& text);

}
