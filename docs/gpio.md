# Bảng gán chân GPIO

Đây là nguồn sự thật khi viết firmware và khi đấu dây. Nếu đổi chân thì sửa file này trước, rồi mới sửa code.
Bảng gốc lấy từ `docs/plan/ke-hoach.html`, đã được đổi chân ngày 07/11/2026 (xem cuối file). Sơ đồ trực quan theo đúng thứ tự chân board mở rộng: `docs/so-do-noi-chan.html`.

## guard (ESP32 A: cửa, bếp, an ninh)

| # | Thiết bị | Chân | Ghi chú |
|---|---|---|---|
| 7 | Servo cửa SG90 | GPIO4 | Dây đỏ nối 5V adapter, không lấy từ ESP32 |
| 8 | OLED 0,96" (I2C) | GPIO21 SDA, GPIO22 SCL | |
| 9 | Relay quạt hút | GPIO32 | Quạt lấy điện 5V từ adapter qua tiếp điểm relay |
| 10 | Buzzer | GPIO27 | Module buzzer thụ động 5V: phát bằng xung PWM, tắt thì thả chân về đầu vào, không xuất mức cao vì 3,3 V chưa tắt hẳn module (xem `docs/mqtt-topics.md`) |
| 11 | RC522 (SPI) | GPIO16 SDA (SS), 17 SCK, 5 MOSI, 18 MISO, 19 RST | **Nguồn 3,3V, không cắm 5V.** Năm chân liền nhau, đúng thứ tự trên module. SPI chạy qua GPIO matrix nên chân tùy ý, tốc độ 4 MHz |
| 12 | Công tắc từ MC-38 | GPIO26 | Một dây vào chân, một dây vào GND, đặt `INPUT_PULLUP` trong code, không cần điện trở ngoài |
| 13 | MQ-2 (AO) | GPIO35 | Cấp 5V từ adapter. AO qua cầu phân áp hai điện trở 10 kΩ (AO, 10 kΩ, GPIO35, 10 kΩ, GND): GPIO35 nhận 2,5 V khi AO ra 5 V |

## comfort (ESP32 B: phòng khách, phòng ngủ, ban công)

| # | Thiết bị | Chân | Ghi chú |
|---|---|---|---|
| 1 | Đèn trần (LED trắng) | GPIO15 | Qua 220 Ω, PWM chỉnh độ sáng. Đổi từ GPIO25 ngày 17/12/2026. GPIO15 là chân khởi động (MTDO): LED chỉ nối từ chân xuống GND. Lúc bật nguồn LED có thể nháy một lần, và ROM không in log khởi động ra Serial vì chân bị kéo xuống |
| 2 | Đèn ngủ (LED vàng) | GPIO13 | Qua 220 Ω, PWM. Đổi từ GPIO26 ngày 17/12/2026 |
| 3 | Quạt phòng khách (MOSFET, PWM) | GPIO16 | Module MOSFET LR7843 cách ly opto EL817. Chân PWM của module vào GPIO16, quạt lấy điện 5V từ adapter qua module. Tần số và duty tối thiểu: `kFanPwmHz`, `kFanMinDuty` trong `comfort/main.cpp` (xem `docs/mqtt-topics.md`) |
| 4 | DHT22 (module 3 chân) | GPIO14 | Nguồn 3,3V. Đọc chậm nhất 2 giây một lần, firmware đọc 10 giây một lần |
| 5 | Quang trở (module LM393, chân AO) | GPIO34 | Cấp **3,3V**, AO nối thẳng GPIO34, chân DO không dùng. ADC1, đọc được khi WiFi bật (xem `docs/mqtt-topics.md`) |
| 16 | Cảm biến mưa (AO) | GPIO39 | Đọc chân AO, không dùng chân DO. Cấp **3,3V**. ADC1, chân chỉ đọc. Khô khoảng 4095, ướt khoảng 2100 đến 2400. Ngưỡng ướt dưới 3300, khô từ 3800 (đo ngày 21/12/2026). Đổi từ DO (GPIO35) ngày 21/12/2026 |
| 17 | Servo giàn phơi SG90 | GPIO32 | Dây đỏ nối 5V adapter |
| 19 | Nút cảm ứng TTP223 | GPIO19 | Đổi từ GPIO27 ngày 17/12/2026 vì hay nhiễu, nháy. Nguồn 3,3V. Chạm thì board tự bật tắt đèn trần, mất mạng vẫn dùng được (xem `docs/mqtt-topics.md`) |

## Cần nhớ

- GPIO34, 35, 36, 39 chỉ **đọc**, không có pull-up/pull-down nội. Không dùng làm đầu ra.
- Không dùng GPIO6 đến 11 (nối flash) và hạn chế GPIO0, 2, 12, 15 (ảnh hưởng lúc khởi động). GPIO0 là nút BOOT của board, firmware dùng nó làm nút mở WiFi cấu hình (giữ 3 giây sau khi board đã chạy), không nối thêm gì vào chân này.
- GPIO2 là LED có sẵn trên board, dùng cho bản thử đầu tiên.
- Mọi servo, relay, quạt lấy nguồn 5V từ adapter, chung GND với ESP32.
- GPIO16 và 17 (RX2, TX2) chỉ dùng được trên ESP32-WROOM. Bản WROVER dùng hai chân này cho PSRAM.
- Board mở rộng: jumper 3.3/5V đặt ở **3,3V** để hàng V là 3,3V. Đo hàng V bằng đồng hồ vạn năng trước khi cắm RC522.
- Với servo và relay, rút dây V khỏi đầu cắm 3 chân rồi nối riêng vào 5V adapter. Cắm thẳng thì V chỉ có 3,3V.

## Lịch sử đổi chân

**16/12/2026, chủ dự án quyết định:** bỏ cảm biến chuyển động PIR HC-SR501 (#6, GPIO39) khỏi comfort vì không dùng. GPIO39 để trống. Số thiết bị 6 để trống, không đánh số lại.

**16/12/2026, chủ dự án và Hoàng quyết định khi lắp mạch xong:** bỏ servo rèm (#14, GPIO13), vòng LED WS2812 (#15, GPIO33) và servo giàn phơi (#17, GPIO32) khỏi comfort. **21/12/2026, chủ dự án quyết định lắp lại servo giàn phơi (#17, GPIO32)**, nên giàn phơi được khôi phục ở firmware, server và web; rèm và WS2812 vẫn bỏ. Các chân GPIO13 và GPIO33 không còn dùng cho thiết bị đã bỏ; số thiết bị không đánh số lại. Các bảng đổi chân bên dưới là lịch sử, giữ nguyên.

**07/11/2026, chủ dự án duyệt** (đề xuất trong `docs/so-do-noi-chan.html`). Mục tiêu: dây của cùng một thiết bị nằm sát nhau, đúng thứ tự chân trên module, ít bắt chéo, thiết bị cùng phòng nằm gần nhau. Với bảng cũ, guard có 11 chỗ dây bắt chéo, bảng mới còn 1 (SDA/SCL của OLED, do thứ tự chân module khác cổng I2C); comfort cả hai bảng đều 0.

| Thiết bị | Board | Cũ | Mới | Lý do |
|---|---|---|---|---|
| Servo cửa | guard | GPIO13 | GPIO4 | Gom cụm cửa vào (OLED, RC522, servo) |
| RC522 | guard | GPIO5, 18, 23, 19, 4 (SS, SCK, MOSI, MISO, RST) | GPIO16, 17, 5, 18, 19 | Năm chân liền nhau, đúng thứ tự module |
| Relay quạt hút | guard | GPIO16 | GPIO32 | Cạnh MQ-2 (cụm bếp), nhường GPIO16 cho RC522 |
| MC-38 | guard | GPIO34 | GPIO26 | Có pull-up nội, bỏ điện trở 10 kΩ |
| MQ-2 | guard | GPIO36 | GPIO35 | Cạnh relay quạt hút |
| Vòng LED WS2812 | comfort | GPIO32 | GPIO33 | Cạnh đèn trần, nhường GPIO32 cho servo giàn phơi |
| Servo giàn phơi | comfort | GPIO33 | GPIO32 | Cạnh cảm biến mưa (cụm ban công) |
| Cảm biến mưa | comfort | GPIO34 | GPIO35 | Cạnh servo giàn phơi |
| Quang trở | comfort | GPIO35 | GPIO34 | Cảm biến phòng khách |

**17/12/2026, chủ dự án quyết định.** Đèn ngủ (comfort) đổi từ GPIO26 sang GPIO13, dùng chân của servo rèm đã tắt. GPIO13 không phải chân khởi động nên dùng làm đầu ra PWM được.

**17/12/2026, chủ dự án quyết định.** Nút cảm ứng TTP223 (comfort) đổi từ GPIO27 sang GPIO19 vì ở GPIO27 hay nhiễu làm nút nháy.

**17/12/2026, chủ dự án quyết định.** Đèn trần (comfort) đổi từ GPIO25 sang GPIO15 (đã cân nhắc GPIO12 nhưng bỏ vì GPIO12 quyết định điện áp flash, kéo lên mức cao lúc bật nguồn thì board không khởi động). GPIO15 là chân khởi động nhưng chỉ ảnh hưởng log khởi động, LED qua 220 Ω xuống GND thì an toàn.

**21/12/2026, chủ dự án quyết định.** Cảm biến mưa (comfort) đổi từ đọc chân DO (GPIO35) sang đọc chân AO (GPIO39, chân của PIR đã tắt). Núm chỉnh trên module chỉ có hai trạng thái luôn sáng hoặc luôn tối, không tìm được điểm đặt ngưỡng. Đọc AO thì ngưỡng nằm trong code. Cấp 3,3V cho module để AO không vượt 3,3V.
