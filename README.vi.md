# Domisen

[English](README.md)

Mô hình nhà thông minh dùng hai ESP32. Bo mạch gửi dữ liệu cảm biến và nhận lệnh qua MQTT, máy chủ lưu trữ, tự động hóa và phục vụ ứng dụng web.

<p align="center">
  <img src="docs/screenshots/overview.png" width="100%" alt="Web Domisen trên máy tính và hai điện thoại: mặt bằng nhà, thiết bị phòng khách và luật tự động">
</p>

<p align="center">
  <img src="docs/images/system.vi.svg" width="100%" alt="Hai board ESP32, MQTT broker, server cùng PostgreSQL và web">
</p>

## Tính năng

- Điều khiển đèn, quạt, cửa, giàn phơi từ web, theo chế độ hoặc bằng giọng nói.
- Theo dõi nhiệt độ, độ ẩm, ánh sáng, mưa, khí gas, có biểu đồ và nhật ký.
- Cảnh báo gas xử lý ngay trên bo mạch, chống trộm khi vắng nhà, thông báo đẩy.
- Luật tự động có sẵn, luật tự tạo và hẹn giờ.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `firmware/` | Chương trình cho hai bo mạch `guard` và `comfort` (C++, PlatformIO) |
| `server/` | Máy chủ (Bun, TypeScript, PostgreSQL) |
| `web/` | Ứng dụng web (React) |
| `broker/` | Cấu hình Mosquitto |
| `.railway/` | Triển khai lên Railway |
| `docs/` | Tài liệu |

## Bắt đầu

Xem [`docs/setup.md`](docs/setup.md). Toàn bộ tài liệu: [`docs/README.md`](docs/README.md). Quy tắc làm việc: [`AGENTS.md`](AGENTS.md).
