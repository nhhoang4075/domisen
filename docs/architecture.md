# Kiến trúc firmware: lõi và adapter

Học theo project Xóm (`packages/core`, `packages/services`, `packages/adapters`). Luật nằm trong file này là nguồn sự thật:
code khác luật là code sai.

## Các phần (`firmware/src/`)

Code dùng chung nằm trong `src/shared/`, điểm vào của từng board nằm cạnh nó (`src/guard/`, `src/comfort/`).

| Thư mục | Chứa | Được include |
|---|---|---|
| `shared/core` | Luật thuần (độ sáng, gamma, chuyển trạng thái đèn) và **port**: `Transport`, `PwmOutput`, `Clock`, `ClimateSensor`, `DigitalOutput`, `DigitalInput`, `AnalogInput`, `TextDisplay`, `CardReader` | Chỉ thư viện chuẩn C++ |
| `shared/protocol` | Tên topic, mã hóa và giải mã JSON của lệnh, trạng thái, lỗi | ArduinoJson, thư viện chuẩn |
| `shared/services` | `Hub` (đăng ký thiết bị, chuyển lệnh, báo trạng thái, nhịp uptime), `Device`, `DimmableLight`, `SpeedFan`, `ClimateDevice`, `SwitchDevice`, `BinarySensorDevice`, `GasSensorDevice`, `GasSafety`, `LightSensorDevice`, `PositionDevice`, `DisplayDevice`, `CardReaderDevice`, nhận port qua constructor | `shared/core`, `shared/protocol` |
| `shared/setup` | Cấu hình mạng không cần nạp lại firmware: `NetConfig` (kiểm tra WiFi, broker, đọc form, giữ mật khẩu cũ), `SetupPage` (điền dữ liệu vào các file HTML trong `shared/setup/web/`), `SetupPortalPolicy` (khi nào mở, đóng WiFi cấu hình), cổng `NetConfigStore`. Thuần, được dùng chữ "WiFi" nhưng không dính thư viện phần cứng | không |
| `shared/adapters_esp32` | Cài đặt port bằng phần cứng thật: `MqttTransport` (WiFi + PubSubClient + dò tên `.local` qua mDNS), `SetupPortal` (WiFi cấu hình, trang web, DNS bắt cổng), `NvsNetConfigStore` (lưu flash), `Esp32Pwm`, `ArduinoClock`, `Dht22Sensor` (thư viện DHT của Adafruit), `Esp32DigitalOut`, `Esp32DigitalIn`, `Esp32AnalogIn`, `Esp32ToneOutput`, `Ssd1306Display`, `Rc522Reader` | `shared/core`, Arduino, PubSubClient |
| `shared/adapters_fake` | Bản giả để test trên laptop: `FakeTransport`, `FakePwm`, `FakeClock`, `FakeClimateSensor`, `FakeDigitalOutput`, `FakeDigitalInput`, `FakeAnalogInput`, `FakeTextDisplay`, `FakeCardReader` | `shared/core` |
| `guard/`, `comfort/` | Chỉ **lắp ráp**: tạo adapter, tạo thiết bị, đưa vào `Hub` | Tất cả |

## Luật

1. **Lõi thuần.** `core` và `services` không include `Arduino.h`, `WiFi.h`, `PubSubClient.h` hay adapter. Mỗi môi trường trong `platformio.ini` chọn phần được biên dịch bằng `build_src_filter`: board thật lấy lõi + `shared/adapters_esp32`, môi trường `native` lấy lõi + `shared/adapters_fake`. `native` không có `Arduino.h`, nên lõi lỡ dính phần cứng là biên dịch lỗi. `tools/check-purity.sh` kiểm tra thêm.
2. **Cách include:** `#include <shared/core/Ports.h>`, tức đường dẫn tính từ `src/`, không dùng đường dẫn `../`.
3. **Một tên, một nguồn.** Topic chỉ được ghép trong `protocol/Topics.h`. Không viết chuỗi `"domisen/..."` ở chỗ khác.
4. **Thiết bị không biết phần cứng.** `DimmableLight` nhận `PwmOutput&`, không biết chân GPIO hay kênh LEDC. Đèn trần và đèn ngủ dùng chung một lớp, chỉ khác id và PWM.
5. **Thiếu cấu hình thì dừng.** Thiếu WiFi hoặc broker thì board báo lỗi và dừng ngay, không âm thầm chạy tiếp.
6. **Mỗi port có contract test** (`test/test_contracts`), chạy cho mọi adapter có thể chạy trên laptop (hiện là bản giả).
   Adapter thật cần board nên chỉ kiểm tra được khi nạp lên thiết bị.
7. **Đổi thiết kế thì sửa file này trước.**

## Port và adapter

| Port | Adapter thật | Bản giả |
|---|---|---|
| `Transport` (MQTT) | `MqttTransport` | `FakeTransport` (ghi lại tin đã gửi, giả lập nhận tin) |
| `PwmOutput` | `Esp32Pwm` (LEDC) | `FakePwm` |
| `Clock` | `ArduinoClock` (`millis()`) | `FakeClock` (tua được) |
| `ClimateSensor` (nhiệt độ, độ ẩm) | `Dht22Sensor` | `FakeClimateSensor` (đặt trước giá trị đọc được) |
| `DigitalOutput` (bật tắt: relay) | `Esp32DigitalOut` (lo luôn chuyện relay chạy mức thấp) | `FakeDigitalOutput` |

## Thiết bị chỉ gửi số đo (cảm biến)

Cảm biến không nhận lệnh mà tự gửi trạng thái theo chu kỳ. `Device` có hàm `tick(nowMs)`: Hub gọi mỗi vòng `loop()` khi đã nối broker,
thiết bị tự đo giờ và trả `true` khi cần gửi lại state (Hub gửi retain). Đèn không cần làm gì vì mặc định `tick` trả `false`.
Khi cảm biến đọc lỗi, state gửi giá trị `null` thay vì giữ số cũ, để bên nhận biết cảm biến đang hỏng.
Cảm biến nhận lệnh thì trả lỗi "chỉ đọc" như mọi lệnh sai.

## Thiết bị bật tắt (relay)

`SwitchDevice` dùng cho mọi thiết bị chỉ có bật và tắt (quạt hút bếp...), chỉ khác id và `DigitalOutput`.
Lõi chỉ biết "bật" hay "tắt" theo nghĩa logic: relay chạy mức thấp (active low) hay mức cao là việc của adapter `Esp32DigitalOut`.
Khởi động luôn ở trạng thái tắt, và adapter đặt mức "tắt" trước khi bật chế độ đầu ra để relay không nháy lúc khởi động.
Việc tự bật quạt theo nhiệt độ **không nằm trên board**: đó là luật tiện nghi, chạy trên server (xem `docs/plan`, nguyên tắc "việc an toàn xử lý ngay tại nhà").
Board chỉ nhận lệnh `on` và báo state. Quạt hút khi có gas (an toàn) do board guard tự quyết, mô tả ở mục "Quy tắc an toàn gas" bên dưới.

## Quạt phòng khách chỉnh tốc độ

Quạt phòng khách dùng lớp dịch vụ `SpeedFan`: cùng lệnh `on`/`level` và trạng thái `LightState` với đèn, nhưng luật khác. `core/Fan.h` có `fanDuty` (tuyến tính từ duty tối thiểu, không bù gamma) và `fanNeedsKick` (kick-start (chạy hết ga lúc khởi động): từ đứng yên lên duty thấp thì chạy hết ga một lúc). `SpeedFan` nhận `Clock` để đo thời gian kick và hết kick ở `tick` của Hub. Adapter vẫn là `Esp32Pwm`, bản giả `FakePwm`.

## Port, lớp dịch vụ và adapter của từng thiết bị

Nội dung chi tiết (topic, trường, chân, thư viện) nằm ở `docs/mqtt-topics.md`. Ở đây chỉ ghi phần kiến trúc: port, lớp, chỗ đặt.

| Thiết bị | Port | Lớp dịch vụ | Adapter thật | Bản giả |
|---|---|---|---|---|
| Cảm biến mưa, nút cảm ứng, công tắc từ MC-38 | `DigitalInput` (`read()` trả `bool`) | `BinarySensorDevice` (id, tên trường, mức tín hiệu, chống nhiễu 50 ms) | `Esp32DigitalIn(pin, pullup)` (`pullup` bật `INPUT_PULLUP`, dùng cho MC-38) | `FakeDigitalInput` |
| Còi, quạt hút bếp | `DigitalOutput` (đã có) | `SwitchDevice` (đã có) | `Esp32ToneOutput` (còi thụ động, phát xung) và `Esp32DigitalOut` (quạt hút, đã có) | `FakeDigitalOutput` (đã có) |
| Servo cửa | `PwmOutput` (đã có) | `PositionDevice` (các vị trí có tên và góc); luật đổi góc ra duty nằm ở `core` | `Esp32Pwm(pin, kênh, 50, 16)` (đã có) | `FakePwm` (đã có) |
| OLED | `TextDisplay` (`show(các dòng)`) | `DisplayDevice` (kiểm tra ký tự được nhận, số dòng, độ dài) | `Ssd1306Display` | `FakeTextDisplay` |
| RC522 | `CardReader` (`poll()` trả UID hoặc rỗng) | `CardReaderDevice` (chống lặp 2 giây) | `Rc522Reader` | `FakeCardReader` |
| Quang trở (module LM393) | `AnalogInput` (dùng lại) | `LightSensorDevice` (trung bình 8 mẫu, chuẩn hóa chiều AO, `dark` có trễ; luật ở `core/LightSensor.h`) | `Esp32AnalogIn` (dùng lại) | `FakeAnalogInput` (dùng lại) |
| MQ-2 | `AnalogInput` (`read()` trả 0 đến 4095) | `GasSensorDevice` (làm nóng, trung bình 8 mẫu, báo động có trễ; luật trễ nằm ở `core/Gas.h`, hàm trễ chung ở `core/Hysteresis.h`) | `Esp32AnalogIn` | `FakeAnalogInput` |

- `Device` có hai hàm với giá trị mặc định cũ: `virtual bool retainState() const { return true; }` và `virtual bool publishOnConnect() const { return true; }`. Hub dùng chúng khi gửi state. Chỉ `CardReaderDevice` trả `false`.
- **Quy tắc an toàn gas:** `GasSafety` (services) nối `GasSensorDevice` với hai `SwitchDevice` (còi, quạt hút) qua `onAlarmChange`. `SwitchDevice` có `setOn()` (bật tắt từ code trên board, báo `Hub` gửi state qua `tick`) và `lockOn()` (từ chối lệnh tắt). `Device` thêm `virtual bool runsOffline() const { return false; }`: `Hub::loop` vẫn tick các thiết bị này khi mất kết nối broker (không gửi state), nên quy tắc an toàn chạy được khi offline.
- **Nút cảm ứng điều khiển đèn trần:** `TouchToggle` (services) nối `BinarySensorDevice` (nút TTP223) với `DimmableLight` (đèn trần) qua `BinarySensorDevice::onChange`: chạm (giá trị đổi sang true sau chống nhiễu, không tính lần đọc đầu) thì gọi `DimmableLight::setOn(!isOn())`. `BinarySensorDevice` có `setRunsOffline()` (mặc định false) và `DimmableLight` luôn `runsOffline()` để nhận cờ "đổi từ board" qua `tick`, như `SwitchDevice`. Dùng lại `applyLightCommand`, không có luật mới ở `core`.
- Mỗi port mới có contract test (luật 6) và bản giả; mỗi lớp dịch vụ có test chạy trên laptop với bản giả.
- Thư viện bên thứ ba chỉ được include trong `adapters_esp32`. Thư viện nào chỉ board `comfort` hoặc `guard` cần thì khai báo `lib_deps` riêng cho env đó, và env còn lại loại file adapter tương ứng khỏi `build_src_filter` (giống `Dht22Sensor` cho `guard`).

## Nối broker không chặn lâu

`transport.loop()` và `hub.loop()` chạy nối tiếp trong cùng một vòng `loop()` của board, nên lúc `MqttTransport` chờ broker thì không thiết bị nào được tick, kể cả quy tắc an toàn gas. Vì vậy mỗi lần thử nối broker bị giới hạn thời gian chặn: `kBrokerConnectTimeoutMs` = 1000 ms cho bước nối TCP (mặc định của thư viện là 3000 ms) và `kBrokerReplyTimeoutSec` = 2 giây chờ CONNACK (mặc định `MQTT_SOCKET_TIMEOUT` là 15 giây), hai hằng số trong `MqttTransport.cpp`. Thời gian chặn tối đa mỗi lần thử: khoảng 1 giây khi không ai trả lời, khoảng 3 giây khi TCP nối được nhưng broker im lặng. Chu kỳ thử lại tăng dần 1, 2, 4, 8 rồi 15 giây. Mỗi lần thử in lên Serial thời gian đã chặn để đo trên board. Adapter thật không chạy được trên laptop, nên phần này chỉ kiểm tra được trên board (xem issue #26). Nếu số đo vẫn chưa đạt thì chạy MQTT ở task riêng, nhưng phải có khóa dữ liệu giữa hai task.

Mất kết nối quá lâu thì board tự nối lại WiFi từ đầu: nếu quá `kLinkRecoverAfterMs` = 30 giây không có WiFi và broker cùng nối được, `MqttTransport` bỏ socket cũ, ngắt rồi nối lại WiFi (luật thời gian nằm ở `core/LinkRecovery.h`, có test), và lặp lại mỗi 30 giây cho tới khi nối được. Cố ý **không** khởi động lại cả board: guard chạy quy tắc an toàn gas ngoại tuyến, khởi động lại làm mất 60 giây làm nóng cảm biến (issue #59).

## Thêm một thiết bị

1. Nếu là loại mới (relay, servo...): thêm luật thuần ở `core`, mã hóa ở `protocol`, lớp thiết bị ở `services`, có test với bản giả.
   Nếu là loại đã có (thêm một đèn nữa): bỏ qua bước này.
2. Nếu cần loại phần cứng mới: thêm port vào `core/Ports.h`, adapter thật và bản giả, contract test.
3. Trong `src/<board>/main.cpp` (`guard` hoặc `comfort`): tạo adapter, tạo thiết bị với id theo `docs/mqtt-topics.md`, gọi `hub.add(...)`. Hub tự đăng ký topic lệnh, chuyển lệnh, gửi trạng thái.
4. Cập nhật `docs/gpio.md` và `docs/mqtt-topics.md`.

## Chạy kiểm tra

```bash
cd firmware
pio test -e native        # test lõi, protocol, services, contract trên laptop, không cần board
pio run                   # biên dịch cả hai board
tools/check-purity.sh     # lõi không dính phần cứng
```

## Cấu hình WiFi và broker ngay trên board

Board nhớ WiFi và broker trong flash (NVS). Flash chưa có gì thì dùng mặc định trong `domisen_config.h`.

- **Giao diện trang cấu hình** là file thường trong `firmware/src/shared/setup/web/`: `setup.html`, `saved.html`, `page.css`, `favicon.svg`. Sửa giao diện là sửa các file này, mở thẳng `setup.html` bằng trình duyệt để xem khung. Chỗ `{{tên}}` trong HTML do `SetupPage.cpp` điền lúc chạy (giá trị từ ngoài luôn qua `htmlEscape`, và chữ `{{...}}` trong tên WiFi không bị điền lại). Trước mỗi lần build, `firmware/tools/embed_web.py` gộp CSS và favicon vào HTML, bỏ chú thích rồi chuyển thành chuỗi C++ (`domisen_web.h` trong thư mục build, không nằm trong git), nên trang đi cùng firmware trong một lần nạp, không cần nạp thêm hệ thống file.
- **Khi nào mở WiFi cấu hình:** board chưa có WiFi hoặc broker nào, mất WiFi liên tục 1 phút, hoặc giữ nút BOOT (GPIO0) 3 giây. Luật nằm ở `shared/setup/SetupPortalPolicy` và có test native.
- **Cách dùng:** nối điện thoại vào WiFi `Domisen-guard` hoặc `Domisen-comfort` (mật khẩu mặc định `domisen-setup`, đổi bằng `SETUP_AP_PASS` trong `domisen_config.h`). Trang cấu hình tự mở, nếu không thì vào `http://192.168.4.1`. Chọn WiFi, nhập broker, bấm Lưu: board nối ngay, không khởi động lại, nên guard không phải làm nóng lại cảm biến gas.
- **Broker dạng `my-device.local`:** board dò IP qua mDNS mỗi lần thử nối, nên IP máy đổi thì không phải cấu hình lại.
- **Mật khẩu đã lưu không hiện lại trên trang.** Để trống ô mật khẩu là giữ mật khẩu cũ, nhưng chỉ khi đích không đổi: tên WiFi không đổi (mật khẩu WiFi), hoặc địa chỉ, cổng và tên đăng nhập broker đều không đổi (mật khẩu MQTT). Đổi broker mà để trống mật khẩu MQTT thì trang báo nhập lại, để người vào được WiFi cấu hình không trỏ broker sang máy của họ rồi hứng mật khẩu đã lưu.
- **Chỉ phục vụ qua WiFi cấu hình.** Máy chủ web của board nghe cả trên WiFi nhà lẫn WiFi cấu hình, nhưng chỉ trả lời yêu cầu đến qua WiFi cấu hình (địa chỉ 192.168.4.1); yêu cầu từ WiFi nhà bị từ chối 403, và POST có Origin lạ (từ trang web khác) cũng bị chặn. Mật khẩu WiFi cấu hình mặc định `domisen-setup` là chung cho mọi board và nằm trong mã công khai: nơi nhiều người ra vào thì đặt `SETUP_AP_PASS` riêng.
- **Hạn chế:** mật khẩu lưu trong flash dạng chữ thường, như `domisen_config.h`. Mở WiFi cấu hình không dừng thiết bị nào, quy tắc gas của guard vẫn chạy.
