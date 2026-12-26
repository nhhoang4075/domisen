# Kiến trúc firmware

Firmware theo kiến trúc Ports and Adapters: logic nghiệp vụ không phụ thuộc phần cứng, nên kiểm thử được trên máy tính.

## Các phần (`firmware/src/`)

| Thư mục | Chứa | Được include |
|---|---|---|
| `shared/core` | Luật thuần (độ sáng, công suất quạt, góc servo, ngưỡng có trễ) và các **port** | Thư viện chuẩn C++ |
| `shared/protocol` | Tên topic, mã hóa và giải mã JSON | ArduinoJson |
| `shared/services` | `Hub` và các lớp thiết bị, nhận port qua constructor | `core`, `protocol` |
| `shared/setup` | Cấu hình mạng: kiểm tra dữ liệu, trang cấu hình, khi nào mở | Thư viện chuẩn |
| `shared/adapters_esp32` | Cài đặt port bằng phần cứng và thư viện thật | `core`, Arduino |
| `shared/adapters_fake` | Bản giả để kiểm thử | `core` |
| `guard/`, `comfort/` | `main.cpp` chỉ tạo adapter, tạo thiết bị và đăng ký vào `Hub` | Tất cả |

## Luật

1. `core`, `protocol`, `services` không include `Arduino.h`, `WiFi.h`, thư viện phần cứng hay adapter. Kiểm tra bằng `tools/check-purity.sh`.
2. Include tính từ `src/`, ví dụ `#include <shared/core/Ports.h>`, không dùng `../`.
3. Chuỗi topic chỉ được ghép trong `protocol/Topics.h`.
4. Chân GPIO, kênh PWM và thư viện cảm biến chỉ xuất hiện trong `adapters_esp32` và `main.cpp`.
5. Thiếu cấu hình thì dừng và báo lỗi, không chạy tiếp.
6. Mỗi port có bản giả và contract test (`test/test_contracts`).

## Port và adapter

| Port | Adapter trên ESP32 | Bản giả | Lớp dùng |
|---|---|---|---|
| `Transport` | `MqttTransport` | `FakeTransport` | `Hub` |
| `Clock` | `ArduinoClock` | `FakeClock` | `Hub`, `SpeedFan`, `GasSensorDevice` |
| `PwmOutput` | `Esp32Pwm` | `FakePwm` | `DimmableLight`, `SpeedFan`, `PositionDevice` |
| `DigitalOutput` | `Esp32DigitalOut`, `Esp32ToneOutput` | `FakeDigitalOutput` | `SwitchDevice` |
| `DigitalInput` | `Esp32DigitalIn` | `FakeDigitalInput` | `BinarySensorDevice` |
| `AnalogInput` | `Esp32AnalogIn` | `FakeAnalogInput` | `GasSensorDevice`, `LightSensorDevice`, `RainSensorDevice` |
| `ClimateSensor` | `Dht22Sensor` | `FakeClimateSensor` | `ClimateDevice` |
| `CardReader` | `Rc522Reader` | `FakeCardReader` | `CardReaderDevice` |
| `TextDisplay` | `Ssd1306Display` | `FakeTextDisplay` | `DisplayDevice` |

## Vòng chạy

`loop()` của mỗi bo mạch gọi lần lượt `transport.loop()` và `hub.loop()`.

- `Hub` đăng ký topic lệnh của từng thiết bị, chuyển lệnh, gửi trạng thái hoặc lỗi, và gửi uptime 5 giây một lần.
- Thiết bị cần tự gửi (cảm biến) làm việc trong `tick(nowMs)` và trả `true` khi có trạng thái mới.
- Khi mất broker, `Hub` chỉ gọi `tick` cho thiết bị khai báo `runsOffline()`: gas, còi, quạt hút, nút chạm và đèn trần.
- `GasSafety` nối cảm biến gas với còi và quạt hút. `TouchToggle` nối nút chạm với đèn trần.

## Mạng và nối lại

Vì mọi việc chạy trong một vòng lặp, mỗi lần thử nối broker bị giới hạn thời gian chờ: 1 giây cho TCP, 2 giây chờ broker trả lời, 5 giây cho bắt tay TLS.

- Mất broker: thử lại ngay, sau đó giãn 2, 4, 8 rồi 15 giây.
- Quá 30 giây không nối được: khởi động lại WiFi. Không khởi động lại bo mạch, để cảm biến gas không phải làm nóng lại.
- Địa chỉ broker dạng `<tên>.local` được dò bằng mDNS.
- Broker ngoài mạng nội bộ thì dùng TLS và chỉ tin CA của Domisen (`BrokerCa.h`). IP riêng và tên `.local`, `.lan`, `.home` dùng TCP thường.

## Cấu hình mạng trên bo mạch

WiFi và broker lưu trong flash (NVS). Flash trống thì dùng giá trị trong `domisen_config.h`.

**Khi nào mở WiFi cấu hình:** chưa có cấu hình, mất WiFi 1 phút, hoặc giữ nút BOOT 3 giây. Tự đóng khi WiFi đã nối lại được 30 giây, hoặc sau 10 phút.

**Cách dùng:** nối điện thoại vào WiFi `Domisen-guard` hoặc `Domisen-comfort` (mật khẩu `SETUP_AP_PASS`), vào `http://192.168.4.1` nếu trang không tự mở, chọn WiFi, nhập broker rồi bấm Lưu. Bo mạch nối ngay, không khởi động lại.

**Bảo vệ:**

- Trang chỉ trả lời yêu cầu đến qua WiFi cấu hình, từ mạng khác nhận 403.
- Không hiện lại mật khẩu đã lưu. Để trống thì giữ mật khẩu cũ, nhưng chỉ khi đích không đổi (tên WiFi; hoặc địa chỉ, cổng và tên đăng nhập broker).
- Mật khẩu lưu trong flash dạng chữ thường.

Giao diện trang nằm ở `shared/setup/web/`, được `tools/embed_web.py` nhúng vào firmware khi build.

## Thêm một thiết bị

1. Loại mới: thêm luật ở `core`, mã hóa ở `protocol`, lớp thiết bị ở `services`, kèm test.
2. Cần phần cứng mới: thêm port vào `core/Ports.h`, adapter, bản giả và contract test.
3. Trong `main.cpp` của bo mạch: tạo adapter, tạo thiết bị, gọi `hub.add(...)`.
4. Cập nhật [gpio.md](gpio.md), [mqtt-topics.md](mqtt-topics.md) và `server/src/core/devices.ts`.
