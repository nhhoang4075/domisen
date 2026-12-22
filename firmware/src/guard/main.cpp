#include <Arduino.h>
#include <shared/adapters_esp32/ArduinoClock.h>
#include <shared/adapters_esp32/Esp32AnalogIn.h>
#include <shared/adapters_esp32/Esp32DigitalIn.h>
#include <shared/adapters_esp32/Esp32DigitalOut.h>
#include <shared/adapters_esp32/Esp32Pwm.h>
#include <shared/adapters_esp32/Esp32ToneOutput.h>
#include <shared/adapters_esp32/MqttTransport.h>
#include <shared/adapters_esp32/Rc522Reader.h>
#include <shared/adapters_esp32/Ssd1306Display.h>
#include <shared/protocol/Topics.h>
#include <shared/services/BinarySensorDevice.h>
#include <shared/services/CardReaderDevice.h>
#include <shared/services/DisplayDevice.h>
#include <shared/services/GasSafety.h>
#include <shared/services/GasSensorDevice.h>
#include <shared/services/Hub.h>
#include <shared/services/PositionDevice.h>
#include <shared/services/SwitchDevice.h>

#include "domisen_config.h"

using namespace domisen;

#ifndef SETUP_AP_PASS
#define SETUP_AP_PASS "domisen-setup"
#endif

static const char* NODE = "guard";

static adapters::esp32::MqttTransport transport({
    .clientId = NODE,
    .hostname = std::string("domisen-") + NODE,
    .wifiSsid = WIFI_SSID,
    .wifiPass = WIFI_PASS,
    .host = MQTT_HOST,
    .port = MQTT_PORT,
    .user = MQTT_USER,
    .pass = MQTT_PASS,
    .willTopic = protocol::nodeStatusTopic(NODE),
    .setupApPass = SETUP_AP_PASS,
});
static adapters::esp32::ArduinoClock clock_;

static adapters::esp32::Esp32Pwm doorPwm(4, 2, 50, 16);
static const float kDoorClosedDeg = 0.0f;
static const float kDoorOpenDeg = 90.0f;
static services::PositionDevice door("entrance/door", doorPwm, {{"closed", kDoorClosedDeg}, {"open", kDoorOpenDeg}});
static adapters::esp32::Rc522Reader rc522(16, 19, 17, 18, 5);
static services::CardReaderDevice cardReader("entrance/card-reader", rc522);

static const int kAlarmToneHz = 3000;
static adapters::esp32::Esp32ToneOutput alarmOutput(27, 4, kAlarmToneHz);

static const bool kExhaustFanActiveLow = false;
static adapters::esp32::Esp32DigitalOut exhaustFanRelay(32, kExhaustFanActiveLow);
static services::SwitchDevice alarmDevice("house/alarm", alarmOutput);
static services::SwitchDevice exhaustFan("kitchen/exhaust-fan", exhaustFanRelay);

static const int kGasAlarmOnRaw = 1200;
static const int kGasAlarmOffRaw = 1000;
static const uint32_t kGasWarmupMs = 60000;
static const uint32_t kGasSampleMs = 1000;
static const uint32_t kGasPublishMs = 5000;
static const int kGasSamples = 8;
static adapters::esp32::Esp32AnalogIn gasInput(35);
static services::GasSensorDevice gas("kitchen/gas", gasInput, clock_,
                                     {.onRaw = kGasAlarmOnRaw,
                                      .offRaw = kGasAlarmOffRaw,
                                      .warmupMs = kGasWarmupMs,
                                      .sampleMs = kGasSampleMs,
                                      .publishMs = kGasPublishMs,
                                      .samples = kGasSamples});

static services::GasSafety gasSafety(gas, alarmDevice, exhaustFan);

static const bool kWindowSensorActiveLow = false;
static adapters::esp32::Esp32DigitalIn windowInput(26, true);
static services::BinarySensorDevice window("bedroom/window", "open", windowInput, kWindowSensorActiveLow);

static adapters::esp32::Ssd1306Display oled(21, 22, 0x3C);
static services::DisplayDevice display("entrance/display", oled);

static services::Hub hub(NODE, transport, clock_);

void setup() {
  Serial.begin(115200);
  doorPwm.begin();
  hub.add(door);
  rc522.begin();
  hub.add(cardReader);
  alarmOutput.begin();
  exhaustFanRelay.begin();
  gasInput.begin();
  windowInput.begin();
  hub.add(alarmDevice);
  hub.add(exhaustFan);
  hub.add(gas);
  hub.add(window);
  gasSafety.begin();
  oled.begin();
  hub.add(display);
  hub.begin();
  transport.begin();
}

void loop() {
  transport.loop();
  hub.loop();
}
