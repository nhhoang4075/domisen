#pragma once
#include <cstdint>
#include <functional>
#include <optional>
#include <string>
#include <vector>

namespace domisen::core {

class Clock {
 public:
  virtual ~Clock() = default;
  virtual uint32_t nowMs() const = 0;
};

class PwmOutput {
 public:
  virtual ~PwmOutput() = default;
  virtual void write(float duty) = 0;
};

struct ClimateReading {
  float temp;
  float humidity;
};

class ClimateSensor {
 public:
  virtual ~ClimateSensor() = default;
  virtual std::optional<ClimateReading> read() = 0;
};

class DigitalOutput {
 public:
  virtual ~DigitalOutput() = default;
  virtual void write(bool on) = 0;
};

class DigitalInput {
 public:
  virtual ~DigitalInput() = default;
  virtual bool read() = 0;
};

class AnalogInput {
 public:
  virtual ~AnalogInput() = default;
  virtual uint16_t read() = 0;
};

class CardReader {
 public:
  virtual ~CardReader() = default;
  virtual std::optional<std::string> poll() = 0;
};

class TextDisplay {
 public:
  virtual ~TextDisplay() = default;
  virtual void show(const std::vector<std::string>& lines) = 0;
};

class Transport {
 public:
  using MessageHandler = std::function<void(const std::string& topic, const std::string& payload)>;
  using ConnectHandler = std::function<void()>;

  virtual ~Transport() = default;
  virtual bool publish(const std::string& topic, const std::string& payload, bool retain) = 0;
  virtual void subscribe(const std::string& topic) = 0;
  virtual bool connected() const = 0;
  virtual void onMessage(MessageHandler handler) = 0;
  virtual void onConnect(ConnectHandler handler) = 0;
};

}
