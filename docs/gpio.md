# Phần cứng và đấu dây

Hai bo mạch ESP32 DevKit (WROOM) cắm trên board mở rộng. Đổi chân thì sửa file này trước, rồi mới sửa code.

## guard: lối vào, bếp, an ninh

| Thiết bị | Chân | Nguồn | Ghi chú |
|---|---|---|---|
| Servo cửa SG90 | GPIO4 | 5V adapter | Tụ 1000 µF tại cầu đấu |
| Màn hình OLED SSD1306 0,96" | GPIO21 (SDA), GPIO22 (SCL) | 3,3V | I2C, địa chỉ 0x3C |
| Đầu đọc thẻ RC522 | GPIO16 (SS), 17 (SCK), 5 (MOSI), 18 (MISO), 19 (RST) | **3,3V** | SPI, không cấp 5V |
| Công tắc từ MC-38 | GPIO26 | | Dây còn lại vào GND, dùng `INPUT_PULLUP` |
| Cảm biến gas MQ-2 (AO) | GPIO35 | 5V adapter | Qua cầu phân áp hai điện trở 10 kΩ |
| Còi (module buzzer thụ động) | GPIO27 | 5V | Kích mức thấp, xem bên dưới |
| Relay quạt hút | GPIO32 | 5V | Quạt 5V đi qua tiếp điểm COM và NO |

## comfort: phòng khách, phòng ngủ, ban công

| Thiết bị | Chân | Nguồn | Ghi chú |
|---|---|---|---|
| Đèn trần (LED trắng) | GPIO15 | | Qua điện trở 220 Ω, PWM |
| Đèn ngủ (LED vàng) | GPIO13 | | Qua điện trở 220 Ω, PWM |
| Quạt (module MOSFET LR7843) | GPIO16 | 5V adapter | Module có opto cách ly, PWM |
| Nhiệt ẩm DHT22 | GPIO14 | 3,3V | |
| Quang trở (module LM393, AO) | GPIO34 | 3,3V | |
| Cảm biến mưa (AO) | GPIO39 | 3,3V | |
| Nút cảm ứng TTP223 | GPIO19 | 3,3V | |
| Servo giàn phơi SG90 | GPIO32 | 5V adapter | Tụ 1000 µF tại cầu đấu |

## Sơ đồ nối dây

![Sơ đồ nối dây guard](images/wiring-guard.svg)

![Sơ đồ nối dây comfort](images/wiring-comfort.svg)

Vẽ lại sau khi đổi chân: sửa bảng `BOARDS` trong `images/draw_wiring.py` rồi chạy `python3 docs/images/draw_wiring.py`.

## Lý do chọn chân và lưu ý điện

- **Cảm biến analog dùng ADC1** (GPIO34, 35, 39) vì ADC2 không đọc được khi WiFi đang bật. GPIO34 đến 39 chỉ làm đầu vào và không có điện trở kéo nội.
- **Chân ảnh hưởng khởi động:** không dùng GPIO12 (quyết định điện áp flash) và GPIO6 đến 11 (nối flash). GPIO15 chỉ ảnh hưởng log khởi động, nối LED xuống GND là an toàn.
- **GPIO0** là nút BOOT, giữ 3 giây để mở WiFi cấu hình.
- **RC522** dùng năm chân liền nhau đúng thứ tự trên module, SPI đi qua GPIO matrix.
- **Tụ cho servo:** mỗi cầu đấu 5V của servo có một tụ hóa 1000 µF, chân dương vào 5V, chân âm (bên có vạch) vào GND. Tụ bù dòng lúc servo khởi động để điện áp không sụt.
- **MQ-2:** AO có thể lên 5 V, cầu phân áp đưa về tối đa 2,5 V.
- **Còi:** module kích mức thấp ở nguồn 5 V, mức cao 3,3 V của ESP32 không tắt hẳn được nên còi nóng. Khi kêu, firmware phát xung 3 kHz; khi tắt, chân chuyển về đầu vào.
- **Board mở rộng:** jumper chọn 3,3V. Servo, relay, còi và MQ-2 lấy 5V từ adapter, không qua hàng V. Mọi GND nối chung.
