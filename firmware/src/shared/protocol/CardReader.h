#pragma once
#include <string>

namespace domisen::protocol {

std::string encodeCardReaderState(const std::string& uid);
std::string encodeCardReaderEmpty();

}
