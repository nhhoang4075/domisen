# adapters_esp32

Mã duy nhất đụng tới phần cứng ESP32, WiFi và thư viện. Chân và kênh do `main.cpp` của từng board truyền vào.

## File

| File | Việc |
| --- | --- |
| `ArduinoClock.h` | Port đồng hồ. |
| `Dht22Sensor` | DHT22 dùng thư viện Adafruit; đọc nhanh nhất 2 giây một lần. |
| `Esp32AnalogIn` | ADC1 12 bit, suy hao 11 dB (tới khoảng 3,3V). Chỉ chân ADC1 (GPIO32 đến 39) để đọc được khi bật WiFi. |
| `Esp32DigitalIn` | Đầu vào, có thể bật pull-up nội (không dùng cho GPIO34 đến 39). |
| `Esp32DigitalOut` | Đầu ra relay; đặt mức tắt trước khi bật chế độ đầu ra để relay không nháy. |
| `Esp32Pwm` | PWM bằng LEDC, mỗi đầu ra một kênh. |
| `Esp32ToneOutput` | Còi thụ động: bật thì phát xung 50 %, tắt thì thả chân. |
| `Rc522Reader` | RC522 qua SPI, 3,3V. Đọc thanh ghi phiên bản để kiểm tra dây (0x91 hoặc 0x92), đọc xong cho thẻ nghỉ. |
| `Ssd1306Display` | OLED 128x64 bằng U8g2. Hỏi địa chỉ I2C trước vì U8g2 không biết màn hình có mặt không. Dòng Unifont cao 16 px (4 dòng, 16 ký tự Latin), dùng `vietnamese2` vì `vietnamese1` thiếu `Ư`. Chữ căn giữa hai chiều. |
| `NvsNetConfigStore` | Cấu hình trong flash (NVS), còn sau mất điện và nạp lại. `ssid` ghi cuối cùng, đánh dấu bản đã đủ. |
| `MqttTransport` | WiFi và MQTT. |
| `SetupPortal` | WiFi cấu hình, máy chủ web và DNS. |

## MqttTransport

- Chặn thật ngắn, vì trong lúc đó `hub.loop()` không chạy, kể cả quy tắc an toàn gas. Mặc định của thư viện là 3 giây (TCP) và 15 giây (CONNACK); trong LAN 1 giây và 2 giây là dư. Nối TCP trước để PubSubClient bỏ qua bước tự nối.
- Mất broker quá lâu thì nối lại WiFi. Không khởi động lại board: guard giữ quy tắc an toàn khi ngoại tuyến, khởi động lại sẽ mất 60 giây làm nóng cảm biến gas.
- Cấu hình lưu từ trang được ưu tiên hơn mặc định; thiếu WiFi hoặc broker thì mở portal. Cấu hình mới áp ngay, không khởi động lại.
- `disconnect()` lịch sự làm broker bỏ last will, nên board tự báo "offline" trước khi đổi cấu hình.
- Host `.local` được dò lại trước mỗi lần thử vì IP có thể đã đổi. Thời gian chờ tăng dần tới 15 giây.
- TLS (`setup::needsTls`) chỉ tin CA trong `BrokerCa.h`. Core ESP32 này không kiểm hạn chứng chỉ nên không cần đồng bộ giờ. Lúc nối lại qua đường truyền kém, bắt tay TLS có thể chặn tới 5 giây, quy tắc gas phải chờ trong lúc đó.

## SetupPortal

- AP + STA: vẫn thử nối router trong lúc phát WiFi cấu hình.
- Các địa chỉ điện thoại, máy tính dùng để dò internet được chuyển hướng để trang tự mở. Quét WiFi không chặn.
- ESP32 không quét được khi đang nối dở. Nếu chưa vào được mạng, bo mạch ngừng nối trong vài giây quét rồi nối lại.
- Chỉ phục vụ yêu cầu đến qua WiFi cấu hình: đích phải là địa chỉ AP, người gửi phải nằm trong dải mạng AP, `Origin` của POST phải là trang của board, không thì trả 403. Máy chủ cũng nghe trên WiFi nhà, nơi người lạ hay trang web độc không được đổi cấu hình.
- Trang "Đang nối" hỏi `/status` mỗi giây.
