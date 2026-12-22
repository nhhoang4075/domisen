#pragma once
#include <optional>
#include <string>

namespace domisen::protocol {

struct LightCommand {
  std::optional<bool> on;
  std::optional<int> level;
};

bool decodeLightCommand(const std::string& payload, LightCommand& out, std::string& error);
std::string encodeLightState(bool on, int level);

}
