# Cài đặt và chạy

Cần có: [Mosquitto](https://mosquitto.org/download/), [Bun](https://bun.com), PostgreSQL 16, [PlatformIO](https://platformio.org).

Trên macOS:

```bash
brew install mosquitto oven-sh/bun/bun postgresql@16 platformio
```

## 1. Broker

```bash
cd broker
mosquitto_passwd -c passwd domisen
mosquitto -c mosquitto.conf
```

`mosquitto_passwd` chỉ cần chạy một lần để tạo mật khẩu. Chỉ mở broker ở mạng tin cậy. Chi tiết: [broker/README.vi.md](../broker/README.vi.md).

## 2. Máy chủ và web

```bash
brew services start postgresql@16
createdb domisen
bun install
cd server
cp .env.example .env
bun run start
```

`bun install` chạy ở thư mục gốc. Điền `MQTT_PASSWORD`, `DATABASE_URL` và nên đặt `ACCESS_PIN` trong `server/.env`.

Mở <http://localhost:3000>. Điện thoại cùng mạng vào `http://<IP máy tính>:3000`. Cách cài trên Windows, bật HTTPS và cài web lên điện thoại: [server/README.vi.md](../server/README.vi.md), [web/README.vi.md](../web/README.vi.md).

## 3. Bo mạch

```bash
cd firmware
cp include/domisen_config.example.h include/domisen_config.h
pio run -e guard -t upload
pio run -e comfort -t upload
pio device monitor
```

Điền WiFi, địa chỉ broker, tài khoản MQTT và `SETUP_AP_PASS` trong `domisen_config.h` trước khi nạp. Đổi mạng sau này thì không cần nạp lại: xem [architecture.md](architecture.md#cấu-hình-mạng-trên-bo-mạch).

Để trình soạn thảo nhận đúng thư viện ESP32, chạy `firmware/tools/setup-editor.sh` một lần.

## Thử khi chưa có bo mạch

Dùng [MQTTX](https://mqttx.app) nối vào broker, theo dõi `domisen/#` và gửi trạng thái giả theo [mqtt-topics.md](mqtt-topics.md), ví dụ `domisen/living/climate/state` với `{"temp":31,"humidity":60}`. Hoặc dùng dòng lệnh:

```bash
mosquitto_sub -h localhost -u domisen -P '<mật khẩu>' -t 'domisen/#' -v
```

## Kiểm thử

| Phần | Lệnh |
|---|---|
| Firmware | `cd firmware && pio test -e native && bash tools/check-purity.sh && pio run` |
| Máy chủ | `cd server && bun test && bun run typecheck` |
| Web | `cd web && bun test && bun run typecheck && bun run build` |

Đặt `TEST_DATABASE_URL` (database có tên kết thúc bằng `_test`) để chạy thêm kiểm thử PostgreSQL.

## Chạy trên Internet

Máy chủ, broker và PostgreSQL chạy trên Railway, tự triển khai từ nhánh `main`: [.railway/README.vi.md](../.railway/README.vi.md).
