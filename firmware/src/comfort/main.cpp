// Board comfort: phòng khách, phòng ngủ, ban công. Chỉ lắp ráp: adapter, thiết bị, hub. Xem docs/architecture.md.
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

// Mật khẩu WiFi cấu hình (tối thiểu 8 ký tự), đặt SETUP_AP_PASS trong domisen_config.h để đổi.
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

static adapters::esp32::Esp32Pwm ceilingPwm(15, 0);  // GPIO15 (đổi từ GPIO25 ngày 17/12/2026), kênh LEDC 0
static adapters::esp32::Esp32Pwm nightPwm(13, 1);    // GPIO13, kênh LEDC 1 (chủ dự án đổi từ GPIO26 ngày 17/12/2026)

static services::DimmableLight ceilingLight("living/ceiling-light", ceilingPwm);
static services::DimmableLight nightLight("bedroom/night-light", nightPwm);

// Quạt phòng khách chỉnh tốc độ: module MOSFET LR7843 có opto EL817 (chậm, nên không dùng 25 kHz), PWM vào GPIO16.
// Kênh LEDC 4 (cặp 4 và 5) tách khỏi đèn (0, 1) và servo (2, 3). Hai hằng số chỉnh khi thử trên quạt thật.
static const int kFanPwmHz = 5000;        // quạt rít thì thử tần số khác
static const float kFanMinDuty = 0.3f;     // duty thấp nhất mà quạt đang quay vẫn giữ được vòng quay (ứng với level 1); khởi động đã có kick-start
static const uint32_t kFanKickMs = 500;   // kick-start (chạy hết ga lúc khởi động): chạy hết ga bấy nhiêu ms khi đi từ đứng yên lên duty thấp
static adapters::esp32::Esp32Pwm fanPwm(16, 4, kFanPwmHz);  // GPIO16, kênh LEDC 4
static services::SpeedFan fan("living/fan", fanPwm, clock_, kFanMinDuty, kFanKickMs);

static adapters::esp32::Dht22Sensor dht(14);  // GPIO14
static services::ClimateDevice climate("living/climate", dht);

// Mức tín hiệu "bật" của từng cảm biến (chủ dự án chỉnh khi thử trên module thật):
static const bool kWallButtonActiveLow = false;    // TTP223: HIGH là đang chạm
// Cảm biến mưa đọc chân AO (GPIO39, ADC1) thay vì DO: núm chỉnh trên module chỉ có hai trạng thái luôn sáng hoặc luôn tối.
// AO giảm khi tấm ướt. Chủ dự án đo trên module và tấm mới (21/12/2026), không dùng điện trở phụ: khô 4095, nhỏ nước 2100 đến
// 2400. Ngưỡng nằm giữa, có độ trễ rộng: màng nước còn sót sau mưa (khoảng 3300 đến 3800) vẫn tính là đang mưa.
static const int kRainWetBelowRaw = 3300;      // ướt: rain_raw dưới mức này
static const int kRainDryAtOrAboveRaw = 3800;  // khô: rain_raw đạt mức này
static adapters::esp32::Esp32AnalogIn rainInput(39);  // GPIO39 (VN), chỉ đọc, chân PIR cũ
static adapters::esp32::Esp32DigitalIn wallButtonInput(19);  // GPIO19 (đổi từ GPIO27 ngày 17/12/2026 vì nhiễu)
static services::RainSensorDevice rain("balcony/rain", rainInput,
                                       {.wetBelowRaw = kRainWetBelowRaw, .dryAtOrAboveRaw = kRainDryAtOrAboveRaw});
static services::BinarySensorDevice wallButton("living/wall-button", "pressed", wallButtonInput,
                                               kWallButtonActiveLow);

// Chạm nút thì đèn trần bật hoặc tắt ngay trên board, kể cả khi mất mạng. Xem docs/mqtt-topics.md, mục "Nút cảm ứng điều khiển đèn trần".
static services::TouchToggle wallTouch(wallButton, ceilingLight);

// Cảm biến ánh sáng: module quang trở LDR có LM393, chân AO vào GPIO34 (ADC1), cấp 3,3V, chân DO không dùng.
// Xem docs/mqtt-topics.md, mục "Cảm biến ánh sáng". Ba hằng số dưới đây là giá trị tạm: chủ dự án đo trên module thật
// (che tay thì AO tăng hay giảm; số ở phòng sáng, tối, chạng vạng) rồi chỉnh. light_raw luôn là số lớn nghĩa là sáng hơn.
static const bool kLightAoFallsWhenBright = true;  // true nếu AO giảm khi sáng hơn
static const int kLightDarkBelowRaw = 800;          // dark bật khi light_raw dưới số này
static const int kLightBrightAtOrAboveRaw = 1200;   // dark tắt khi light_raw đạt số này (phải >= kLightDarkBelowRaw)
static adapters::esp32::Esp32AnalogIn lightInput(34);  // GPIO34, ADC1
static services::LightSensorDevice lightSensor("living/light-sensor", lightInput,
                                               {.darkBelowRaw = kLightDarkBelowRaw,
                                                .brightAtOrAboveRaw = kLightBrightAtOrAboveRaw,
                                                .aoFallsWhenBright = kLightAoFallsWhenBright});

// Servo SG90 giàn phơi (kênh LEDC 3; kênh 0 và 1 dùng cho đèn). Chủ dự án lắp lại servo (21/12/2026), nên khôi phục sau
// khi #61 gỡ. Góc là hằng số, chỉnh khi lắp cơ khí.
static adapters::esp32::Esp32Pwm clotheslinePwm(32, 3, 50, 16);  // GPIO32, kênh LEDC 3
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
