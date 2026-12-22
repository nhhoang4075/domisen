#pragma once
#include <cstdint>
#include <string>

namespace domisen::services {

class Device {
 public:
  virtual ~Device() = default;
  virtual const std::string& id() const = 0;
  virtual void begin() {}
  virtual bool tick(uint32_t nowMs) { return false; }
  virtual bool runsOffline() const { return false; }
  virtual bool onCommand(const std::string& payload, std::string& error) = 0;
  virtual std::string stateJson() const = 0;
  virtual bool retainState() const { return true; }
  virtual bool publishOnConnect() const { return true; }
};

}
