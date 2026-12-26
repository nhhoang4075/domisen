# Tổng quan hệ thống

Domisen là mô hình nhà thông minh dùng hai ESP32, điều khiển và giám sát qua web trên máy tính hoặc điện thoại.

![Kiến trúc hệ thống](images/system.vi.svg)

| Lớp | Thành phần |
|---|---|
| Thiết bị | Cảm biến và thiết bị chấp hành trên hai ESP32 |
| Mạng | WiFi, MQTT qua Mosquitto |
| Xử lý và lưu trữ | Máy chủ Bun (TypeScript), PostgreSQL |
| Ứng dụng | Web React, cài được lên điện thoại |

Bo mạch và ứng dụng web không nói chuyện trực tiếp với nhau: web gọi máy chủ, máy chủ nói chuyện với bo mạch qua broker.

## Bo mạch và thiết bị

| Bo mạch | Vai trò | Thiết bị |
|---|---|---|
| `guard` | Lối vào, bếp, an ninh | Cửa servo, đầu đọc thẻ, màn hình OLED, công tắc từ cửa sổ, cảm biến gas, còi, quạt hút |
| `comfort` | Tiện nghi | Đèn trần, đèn ngủ, quạt, nhiệt ẩm, ánh sáng, mưa, giàn phơi, nút cảm ứng |

Tên bo mạch được dùng cho môi trường PlatformIO, thư mục `firmware/src/<tên>/`, MQTT client id, hostname (`domisen-<tên>`) và topic `domisen/node/<tên>/...`.

| Khu vực | Thiết bị | Mã thiết bị | Bo mạch |
|---|---|---|---|
| Phòng khách | Đèn trần | `living/ceiling-light` | comfort |
| | Quạt | `living/fan` | comfort |
| | Nhiệt độ, độ ẩm | `living/climate` | comfort |
| | Ánh sáng | `living/light-sensor` | comfort |
| | Nút cảm ứng | `living/wall-button` | comfort |
| Phòng ngủ | Đèn ngủ | `bedroom/night-light` | comfort |
| | Cửa sổ | `bedroom/window` | guard |
| Bếp | Cảm biến gas | `kitchen/gas` | guard |
| | Quạt hút | `kitchen/exhaust-fan` | guard |
| Lối vào | Cửa chính | `entrance/door` | guard |
| | Đầu đọc thẻ | `entrance/card-reader` | guard |
| | Màn hình | `entrance/display` | guard |
| Ban công | Cảm biến mưa | `balcony/rain` | comfort |
| | Giàn phơi | `balcony/clothesline` | comfort |
| Cả nhà | Còi báo động | `house/alarm` | guard |

## Việc gì xử lý ở đâu

| Việc | Nơi xử lý | Lý do |
|---|---|---|
| Có gas thì bật còi và quạt hút | Bo mạch `guard` | An toàn, phải chạy cả khi mất mạng |
| Chạm nút thì bật tắt đèn trần | Bo mạch `comfort` | Công tắc phải dùng được khi mất mạng |
| Trời tối bật đèn, nóng bật quạt, mưa thu giàn phơi | Máy chủ | Đổi ngưỡng trên web, không phải nạp lại bo mạch |
| Bốn chế độ: Về nhà, Đi ngủ, Tiếp khách, Vắng nhà | Máy chủ | Một chế độ điều khiển thiết bị trên cả hai bo mạch |
| Quẹt thẻ mở cửa | Bo mạch đọc thẻ, máy chủ kiểm tra | Danh sách thẻ quản lý trên web |
| Chống trộm khi vắng nhà | Máy chủ | Cần biết chế độ và phối hợp nhiều thiết bị |
| Luật tự tạo, hẹn giờ | Máy chủ | Lưu trong cơ sở dữ liệu, sửa trên web |

## Đường đi của một lệnh

```mermaid
sequenceDiagram
  participant W as Web
  participant S as Máy chủ
  participant B as Broker
  participant C as comfort
  W->>S: POST /api/devices/living/ceiling-light/cmd {"on":true}
  S->>S: kiểm tra lệnh
  S->>B: domisen/living/ceiling-light/cmd
  S-->>W: 202 Accepted
  B->>C: lệnh
  C->>C: đổi độ sáng
  C->>B: .../state {"on":true,"level":100} (retain)
  B->>S: trạng thái mới
  S-->>W: WebSocket {"type":"device",...}
```

Web chỉ đổi giao diện khi bo mạch báo trạng thái mới. Sau 5 giây chưa nhận được thì web báo "không phản hồi".

## Đường đi của cảnh báo gas

```mermaid
sequenceDiagram
  participant G as guard
  participant B as Broker
  participant S as Máy chủ
  participant W as Web
  G->>G: vượt ngưỡng: bật còi và quạt hút ngay
  G->>B: domisen/kitchen/gas/state {"alarm":true}
  B->>S: trạng thái
  S->>S: bật cảnh báo, ghi nhật ký
  S-->>W: WebSocket và thông báo đẩy
```

Khi mất mạng, bước đầu vẫn chạy. Có mạng lại, bo mạch gửi trạng thái và web cập nhật.
