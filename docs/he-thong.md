# Hệ thống Domisen: các phần và đường đi của dữ liệu

Tài liệu tổng quan cho báo cáo và cho người mới. Chi tiết từng phần nằm ở: firmware `docs/architecture.md`,
MQTT `docs/mqtt-topics.md`, server `docs/server.md`, web `web/README.md`.

## Sơ đồ kiến trúc

```mermaid
flowchart LR
  subgraph house["Mô hình nhà"]
    guard["ESP32 guard<br/>cửa, thẻ từ, OLED, gas, còi,<br/>quạt hút, cửa sổ"]
    comfort["ESP32 comfort<br/>đèn, quạt, DHT22, quang trở, PIR,<br/>rèm, đèn màu, mưa, giàn phơi, nút chạm"]
  end
  subgraph laptop["Laptop chạy hệ thống"]
    broker["Mosquitto<br/>broker MQTT, cổng 1883"]
    server["Server Bun<br/>luật, chế độ, chống trộm,<br/>API REST, WebSocket"]
    db[("PostgreSQL<br/>số đo, nhật ký,<br/>cài đặt, thẻ, luật")]
  end
  web["Dashboard web (React)<br/>máy tính, điện thoại"]

  guard <-- "WiFi, MQTT" --> broker
  comfort <-- "WiFi, MQTT" --> broker
  broker <-- "MQTT" --> server
  server <--> db
  server <-- "HTTP + WebSocket, cổng 3000" --> web
```

Bốn lớp IoT: **thiết bị** (cảm biến, cơ cấu chấp hành trên hai ESP32), **mạng** (WiFi, MQTT qua Mosquitto),
**xử lý và lưu trữ** (server Bun, PostgreSQL), **ứng dụng** (dashboard web).

## Ai quyết định việc gì

| Việc | Ở đâu | Vì sao |
|---|---|---|
| Có gas thì bật còi và quạt hút | Board guard | An toàn: vẫn chạy khi mất WiFi hay server tắt |
| Trời tối và có người thì bật đèn, nóng thì bật quạt, tối đóng rèm, mưa thu giàn phơi | Server (luật cố định) | Tiện nghi: chỉnh ngưỡng trên web được, không cần nạp lại board |
| Chế độ Về nhà, Đi ngủ, Tiếp khách, Vắng nhà | Server | Một lệnh làm nhiều thiết bị trên cả hai board |
| Quẹt thẻ mở cửa | Board đọc thẻ, server kiểm tra thẻ và bật "Về nhà" | Danh sách thẻ sửa trên web |
| Chống trộm khi vắng nhà | Server | Cần biết chế độ, nối cảm biến board này với còi board kia |
| Luật người dùng tự tạo | Server | Lưu ở PostgreSQL, sửa trên web |

## Đường đi của một lệnh: bấm bật đèn trên web

```mermaid
sequenceDiagram
  participant W as Web
  participant S as Server
  participant B as Mosquitto
  participant C as ESP32 comfort
  W->>S: POST /api/devices/living/ceiling-light/cmd {"on":true}
  S->>S: kiểm tra lệnh (checkCommand)
  S->>B: domisen/living/ceiling-light/cmd (không retain)
  S-->>W: 202, ghi nhật ký "Web: Đèn trần: bật"
  B->>C: lệnh
  C->>C: bật PWM
  C->>B: domisen/living/ceiling-light/state {"on":true,...} (retain)
  B->>S: state mới
  S-->>W: WebSocket {"type":"device",...}: nút trên web chuyển sang "Đang bật"
```

Web chỉ đổi giao diện khi board báo state mới, nên giao diện luôn đúng với thiết bị thật.

## Đường đi của một cảnh báo: có gas

```mermaid
sequenceDiagram
  participant G as ESP32 guard
  participant B as Mosquitto
  participant S as Server
  participant W as Web
  G->>G: MQ-2 vượt ngưỡng: bật còi và quạt hút ngay (không chờ ai)
  G->>B: domisen/kitchen/gas/state {"alarm":true}
  B->>S: state
  S->>S: bật cảnh báo "gas", lưu số đo, ghi nhật ký mức alarm
  S-->>W: WebSocket alerts: dải đỏ "Phát hiện gas trong bếp"
```

Mất WiFi thì chỉ bước đầu tiên chạy, và vẫn đủ an toàn. Có mạng lại, board gửi state retain và web cập nhật.

## Chạy cả hệ thống trên một laptop

Thứ tự: broker, PostgreSQL, server, rồi bật board. Cách cài từng phần: `broker/README.md`, `server/README.md`.

1. `cd broker && mosquitto -c mosquitto.conf` (giữ cửa sổ mở).
2. PostgreSQL đang chạy (Mac: `brew services start postgresql@16`; Windows: dịch vụ PostgreSQL tự chạy sau khi cài).
3. `cd server && bun run start`, thấy `Server chạy ở http://localhost:3000/` và `Đã nối broker`.
4. Mở <http://localhost:3000>. Trên điện thoại cùng WiFi: `http://<IP laptop>:3000`.
5. Cắm điện hai board. Trên dashboard, hai nhãn board chuyển sang "đang chạy".

Chưa có board vẫn thử được: gửi state giả bằng MQTTX (xem README gốc), dashboard hiện ngay.
