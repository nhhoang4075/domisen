# Server: hành vi, API và dữ liệu

Server viết bằng Bun + TypeScript, nằm ở `server/`. Nó là **người dùng MQTT duy nhất ra lệnh** cho board (ngoài MQTTX khi thử tay):
nghe mọi topic của dự án, ghi nhớ trạng thái nhà, lưu số đo vào PostgreSQL, đẩy thay đổi xuống web qua WebSocket,
và chuyển lệnh từ web xuống board. Hợp đồng MQTT vẫn là `docs/mqtt-topics.md`; file này mô tả phần server thêm vào.
Code khác file này là lỗi của code (như luật trong `AGENTS.md`).

## Kiến trúc

Giống firmware: lõi thuần và adapter (xem `docs/architecture.md`).

| Thư mục | Chứa | Được import |
|---|---|---|
| `server/src/core` | Luật thuần: tên topic (`topics.ts`, một tên một nguồn), danh sách thiết bị (`devices.ts`), kiểm tra lệnh (`commands.ts`), trạng thái nhà (`house.ts`), cảnh báo (`alerts.ts`), các **port** (`ports.ts`: `Broker`, `Store`, `Clock`, `Logger`) | Chỉ code trong `core` |
| `server/src/services` | `Domisen` (như `Hub` của board): nhận tin, cập nhật trạng thái, lưu, ghi nhật ký, đẩy xuống web, gửi lệnh | `core` |
| `server/src/adapters` | Cài đặt port: `MqttBroker` (MQTT.js), `PostgresStore` (Bun.SQL), bản giả `FakeBroker`, `MemoryStore`, `FakeClock` | `core`, thư viện ngoài |
| `server/src/http.ts` | API REST và WebSocket bằng `Bun.serve` | Tất cả |
| `server/src/main.ts` | Chỉ **lắp ráp**: đọc cấu hình, tạo adapter, tạo `Domisen`, mở HTTP | Tất cả |

Luật:

1. **Một tên, một nguồn.** Chuỗi `"domisen/..."` chỉ ghép trong `core/topics.ts`.
2. **Lõi không biết thư viện ngoài.** `core` và `services` không import `mqtt`, `bun` (SQL, serve) hay adapter. Test dùng bản giả.
3. **Mỗi port có contract test.** `Store` có `test/store.contract.test.ts` chạy cho `MemoryStore` và `PostgresStore`.
4. **Thiếu cấu hình thì dừng.** Thiếu biến môi trường hoặc không nối được PostgreSQL thì in lỗi rõ ràng và thoát mã 1. Mất broker thì **không** dừng: server tự nối lại mỗi 2 giây và từ chối lệnh trong lúc mất kết nối.
5. **Việc an toàn không nằm ở server.** Gas vẫn do board guard tự xử lý (`GasSafety`). Server chỉ báo lên web và ghi nhật ký.

## Cấu hình

Biến môi trường, Bun tự đọc file `server/.env` (sao từ `server/.env.example`):

| Biến | Bắt buộc | Ý nghĩa |
|---|---|---|
| `MQTT_URL` | có | Ví dụ `mqtt://localhost:1883` |
| `MQTT_USERNAME`, `MQTT_PASSWORD` | có | Tài khoản trong `broker/passwd` |
| `DATABASE_URL` | có | Ví dụ `postgres://postgres:postgres@localhost:5432/domisen` |
| `PORT` | không | Cổng HTTP, mặc định `3000` |

## Nhận tin MQTT

Server đăng ký `domisen/#` mỗi lần nối broker.

- **`<phòng>/<thiết-bị>/state`**: nội dung phải là đối tượng JSON, thiết bị phải có trong bảng "Danh sách thiết bị" của `docs/mqtt-topics.md`; khác thì bỏ qua (ghi log). State mới ghi vào trạng thái nhà và đẩy xuống web.
  - Tin **retain** (broker gửi lại lúc server mới nối) chỉ cập nhật trạng thái, **không** lưu thành số đo mới, không ghi nhật ký và không coi là thay đổi (luật tự động không chạy theo tin cũ).
  - Tin mới thì lưu một dòng vào bảng `readings`.
- **`<phòng>/<thiết-bị>/error`**: ghi nhật ký mức `warning`, ví dụ "Quạt phòng khách báo lỗi: level phải là số nguyên từ 0 đến 100".
- **`<phòng>/<thiết-bị>/cmd`**: bỏ qua (đó là lệnh server hoặc MQTTX gửi).
- **`node/<board>/status`**: nội dung chữ thường `online` hoặc `offline`. `offline` thì bật cảnh báo `node:<board>` mức `warning`; `online` hoặc có uptime thì xóa. Đổi trạng thái (không tính retain) thì ghi nhật ký.
- **`node/<board>/uptime`**: số giây, cập nhật trong bộ nhớ và đẩy xuống web, không lưu. Có uptime nghĩa là board đang online.

## Nhật ký (bảng `events`)

| `kind` | Khi nào | Mức |
|---|---|---|
| `gas` | `kitchen/gas` đổi `alarm` (lần đầu chỉ ghi khi `alarm` là `true`) | `alarm` khi có gas, `info` khi hết |
| `node` | Board đổi `online`/`offline` | `warning` khi mất, `info` khi nối |
| `device` | `bedroom/window` đổi `open`, `entrance/door` đổi `position` (không tính lần đầu) | `info` |
| `device-error` | Board gửi `.../error` | `warning` |
| `command` | Server gửi lệnh, kèm nguồn (`Web`, `Luật`, `Chế độ`, `Server`) | `info` |

## Cảnh báo

Cảnh báo là thứ đang còn hiệu lực, hiện ở đầu dashboard, khác nhật ký (đã xảy ra). Mỗi cảnh báo có `id`, `severity`, `message`, `since`.

| `id` | Bật khi | Tắt khi |
|---|---|---|
| `gas` (`alarm`) | State `kitchen/gas` có `alarm: true`, kể cả tin retain | `alarm: false` |
| `node:<board>` (`warning`) | `status` là `offline` | `online` hoặc có uptime |

## Kiểm tra lệnh

Trước khi gửi `.../cmd`, server kiểm tra lệnh theo đúng mục của từng loại thiết bị trong `docs/mqtt-topics.md` (board vẫn tự kiểm tra lại).
Lệnh hợp lệ chỉ giữ các trường board hiểu. Chữ cho OLED được chuẩn hóa về dạng dựng sẵn (NFC) vì board từ chối chữ tổ hợp.
Lệnh gửi **không retain**. Mất broker thì từ chối lệnh (HTTP 503) thay vì để lệnh xếp hàng rồi chạy muộn.

## API REST

Mọi lỗi trả JSON `{"error":"..."}` tiếng Việt.

| Phương thức, đường dẫn | Trả về |
|---|---|
| `GET /api/health` | `{"ok":true,"broker":true}` (`broker`: đang nối broker không) |
| `GET /api/devices` | `{"rooms":{...},"devices":[...]}`: danh sách thiết bị (id, số, tên, board, loại) |
| `GET /api/state` | Ảnh chụp trạng thái: `devices` (state và lúc nhận), `nodes`, `alerts` |
| `POST /api/devices/<phòng>/<thiết-bị>/cmd` | Thân là lệnh như trong `docs/mqtt-topics.md`. `202` `{"ok":true,"command":{...}}`; `400` lệnh sai; `503` mất broker |
| `GET /api/events?limit=50&before=<id>` | Nhật ký mới nhất trước. `limit` 1 đến 500, `before` để xem trang cũ hơn |
| `GET /api/climate/history?minutes=60` | `[{"at","temp","humidity"}]` trung bình theo khoảng, cũ trước. `minutes` 5 đến 10080; mỗi điểm rộng `max(10, ceil(minutes*60/360))` giây (khoảng 360 điểm) |

## WebSocket `/ws`

Chỉ server gửi, web ra lệnh qua REST. Mỗi tin là JSON có `type`:

| `type` | Khi nào | Nội dung |
|---|---|---|
| `snapshot` | Ngay khi mở kết nối | Như `GET /api/state` |
| `device` | Có state mới (kể cả retain) | `deviceId`, `state`, `at` |
| `node` | Board đổi status hoặc gửi uptime | `board`, `node` (`status`, `uptime`, `at`) |
| `event` | Có dòng nhật ký mới | `event` |
| `alerts` | Danh sách cảnh báo đổi | `alerts` (cả danh sách) |

Mất kết nối thì web tự nối lại và nhận `snapshot` mới.

## Dữ liệu (PostgreSQL)

Bảng tạo bằng các file `server/migrations/*.sql`, server tự chạy file chưa chạy lúc khởi động (ghi ở bảng `schema_migrations`).
Đổi cấu trúc bảng thì **thêm file mới**, không sửa file đã có.

| Bảng | Cột chính |
|---|---|
| `readings` | `device_id`, `state` (jsonb), `at`. Chỉ mục `(device_id, at)` |
| `events` | `at`, `kind`, `severity`, `device_id`, `message`, `data` (jsonb) |
| `settings` | `key`, `value` (jsonb) |
