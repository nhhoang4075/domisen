#include <Arduino.h>
#include <shared/adapters_esp32/ArduinoClock.h>
#include <shared/adapters_esp32/Dht22Sensor.h>
#include <shared/adapters_esp32/Esp32AnalogIn.h>
#include <shared/adapters_esp32/Esp32DigitalIn.h>
#include <shared/adapters_esp32/Esp32Pwm.h>
#include <shared/adapters_esp32/MqttTransport.h>
#include <shared/core/Fan.h>
#include <shared/protocol/Topics.h>
#include <shared/services/BinarySensorDevice.h>
#include <shared/services/ClimateDevice.h>
#include <shared/services/DimmableLight.h>
#include <shared/services/Hub.h>
#include <shared/services/LightSensorDevice.h>
#include <shared/services/PositionDevice.h>
#include <shared/services/RainSensorDevice.h>
#include <shared/services/SpeedFan.h>
#include <shared/services/TouchToggle.h>

#include "domisen_config.h"

using namespace domisen;

#ifndef SETUP_AP_PASS
#define SETUP_AP_PASS "domisen-setup"
#endif

static const char* NODE = "comfort";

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

static adapters::esp32::Esp32Pwm ceilingPwm(15, 0);
static adapters::esp32::Esp32Pwm nightPwm(13, 1);

static services::DimmableLight ceilingLight("living/ceiling-light", ceilingPwm);
static services::DimmableLight nightLight("bedroom/night-light", nightPwm);

static const int kFanPwmHz = 5000;
static const float kFanMinDuty = 0.3f;
static const uint32_t kFanKickMs = 500;
static adapters::esp32::Esp32Pwm fanPwm(16, 4, kFanPwmHz);
static services::SpeedFan fan("living/fan", fanPwm, clock_, kFanMinDuty, kFanKickMs);

static adapters::esp32::Dht22Sensor dht(14);
static services::ClimateDevice climate("living/climate", dht);

static const bool kWallButtonActiveLow = false;
static const int kRainWetBelowRaw = 3300;
static const int kRainDryAtOrAboveRaw = 3800;
static adapters::esp32::Esp32AnalogIn rainInput(39);
static adapters::esp32::Esp32DigitalIn wallButtonInput(19);
static services::RainSensorDevice rain("balcony/rain", rainInput,
                                       {.wetBelowRaw = kRainWetBelowRaw, .dryAtOrAboveRaw = kRainDryAtOrAboveRaw});
static services::BinarySensorDevice wallButton("living/wall-button", "pressed", wallButtonInput,
                                               kWallButtonActiveLow);

static services::TouchToggle wallTouch(wallButton, ceilingLight);

static const bool kLightAoFallsWhenBright = true;
static const int kLightDarkBelowRaw = 800;
static const int kLightBrightAtOrAboveRaw = 1200;
static adapters::esp32::Esp32AnalogIn lightInput(34);
static services::LightSensorDevice lightSensor("living/light-sensor", lightInput,
                                               {.darkBelowRaw = kLightDarkBelowRaw,
                                                .brightAtOrAboveRaw = kLightBrightAtOrAboveRaw,
                                                .aoFallsWhenBright = kLightAoFallsWhenBright});

static adapters::esp32::Esp32Pwm clotheslinePwm(32, 3, 50, 16);
static const float kClotheslineInDeg = 90.0f;
static const float kClotheslineOutDeg = 0.0f;
static services::PositionDevice clothesline("balcony/clothesline", clotheslinePwm,
                                            {{"in", kClotheslineInDeg}, {"out", kClotheslineOutDeg}});

static services::Hub hub(NODE, transport, clock_);

void setup() {
  Serial.begin(115200);
  ceilingPwm.begin();
  nightPwm.begin();
  clotheslinePwm.begin();
  fanPwm.begin();
  dht.begin();
  rainInput.begin();
  wallButtonInput.begin();
  lightInput.begin();
  hub.add(ceilingLight);
  hub.add(nightLight);
  hub.add(fan);
  hub.add(climate);
  hub.add(rain);
  hub.add(wallButton);
  wallTouch.begin();
  hub.add(lightSensor);
  hub.add(clothesline);
  hub.begin();
  transport.begin();
}

void loop() {
  transport.loop();
  hub.loop();
}
