# guard (ESP32 A)

Cửa, bếp và an ninh. `main.cpp` chỉ lắp ráp adapter, thiết bị và hub. Xem `docs/architecture.md`.

## Chân

| Thiết bị | Chân | Ghi chú |
| --- | --- | --- |
| Servo cửa SG90 | GPIO4, LEDC 2 | Góc là hằng số, chỉnh khi lắp cơ khí. |
| Đầu đọc thẻ RC522 | SS 16, SCK 17, MOSI 5, MISO 18, RST 19 | SPI qua GPIO matrix. Chỉ 3,3V. |
| Còi (module buzzer thụ động 5V) | GPIO27, LEDC 4 | Xem dưới. |
| Relay quạt hút | GPIO32 | `false` là relay hút khi chân lên cao; module chạy mức thấp thì đổi thành `true`. |
| Cảm biến gas MQ-2 | GPIO35 (ADC1) | AO qua hai điện trở 10 kΩ (cầu phân áp). |
| Công tắc từ MC-38 | GPIO26, `INPUT_PULLUP` | Một dây vào chân, một dây vào GND. Nam châm gần (đóng) đọc LOW, xa hoặc rút dây đọc HIGH (mở). |
| OLED SSD1306 | SDA 21, SCL 22 | Địa chỉ I2C 0x3C. |

## Còi

Module chỉ kêu khi nhận xung nên dùng `Esp32ToneOutput` ở tần số `kAlarmToneHz`. Chân I/O được kéo lên 5V và kích ở mức thấp. Lúc tắt, chân được thả về đầu vào, vì mức HIGH 3,3V không tắt hẳn được và còi bị nóng. Các kênh LEDC dùng chung bộ định thời theo cặp, nên còi dùng kênh 4 để tần số không dính với servo ở kênh 2.

## Ngưỡng gas

Chủ dự án chọn ngày 08/11/2026 từ số đo thật (mỗi giá trị là một lần gửi state, cách nhau 5 giây):

| Tình huống | Giá trị thô |
| --- | --- |
| Không khí sạch | 0 đến 30 |
| Bật lửa đang cháy trước cảm biến | 60 đến 90 |
| Gas từ bật lửa bóp van không châm | 1485, 942, 530, 421, rồi dưới 50 sau khoảng 30 giây |

Ngưỡng (bật 1250, tắt 1100) nằm trong vùng ADC đo chính xác (150 đến 3100 mV tại chân) và cao hơn không khí sạch khoảng 40 lần. Muốn nhạy hơn thì hạ, muốn ít báo giả hơn thì nâng. `kGasAlarmOffRaw` phải nhỏ hơn `kGasAlarmOnRaw`.

## An toàn

Có gas thì còi và quạt hút bật ngay trên board, kể cả khi mất mạng, và không tắt được quạt hút bằng lệnh (`services/GasSafety`).
