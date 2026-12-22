# broker

[English](README.md)

Cấu hình Mosquitto của Domisen, chạy giống nhau trên macOS và Windows. Chỉ **một máy** trong nhóm chạy broker,
các máy khác trỏ `MQTT_HOST` trong firmware tới IP máy đó.

```bash
cd broker
mosquitto_passwd -c passwd domisen    # một lần, hỏi mật khẩu 2 lần
mosquitto -c mosquitto.conf           # giữ cửa sổ này mở; Ctrl+C để tắt
```

- `passwd` không đưa lên git. Gửi mật khẩu cho nhóm qua tin nhắn riêng.
- Chỉ mở broker ở WiFi tin cậy (mạng riêng, hotspot điện thoại).
- Windows: cài Mosquitto từ https://mosquitto.org/download/, thêm thư mục cài đặt vào PATH, rồi chạy cùng các lệnh trên.
- Nếu đã bật Mosquitto qua `brew services`, tắt trước để khỏi trùng cổng 1883: `brew services stop mosquitto`.

`Dockerfile`, `start.sh` và `railway.conf` là broker trên mây (`.railway/`): tài khoản lấy từ `MQTT_USERNAME` và `MQTT_PASSWORD`, thiếu thì không khởi động.

## Chứng chỉ TLS

`sh make-certs.sh mqtt.domisen.nguyenhuyhoang.work` tạo một CA riêng và chứng chỉ cho broker trong `certs/` (git bỏ qua, hạn 10 năm). Chạy lại thì cấp lại chứng chỉ broker bằng CA cũ. Chứng chỉ CA được chép vào firmware (`adapters_esp32/BrokerCa.h`), nên đổi CA là phải nạp lại cả hai board. Giữ `ca-key.pem` trên một máy, không gửi cho ai.
