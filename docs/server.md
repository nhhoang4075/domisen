# Máy chủ

Viết bằng Bun và TypeScript (`server/`). Máy chủ nghe mọi topic của dự án, giữ trạng thái nhà, lưu vào PostgreSQL, chạy tự động hóa và phục vụ ứng dụng web cùng API ở một địa chỉ.

## Kiến trúc

| Thư mục | Chứa |
|---|---|
| `src/core` | Luật thuần: topic, danh sách thiết bị, kiểm tra lệnh, chế độ, truy cập, và các **port** (`Broker`, `Store`, `PushSender`, `Clock`, `Timers`, `Logger`) |
| `src/services` | `Domisen` (trung tâm) và các phần tự động hóa: chế độ, luật có sẵn, luật tự tạo, canh bo mạch, thông báo đẩy |
| `src/adapters` | `MqttBroker`, `PostgresStore`, `WebPushSender` và các bản giả |
| `src/http.ts` | API REST và WebSocket |
| `src/main.ts` | Đọc cấu hình và ghép các phần |

`core` và `services` không import thư viện ngoài hay adapter. Chuỗi `"domisen/..."` chỉ ghép trong `core/topics.ts`. An toàn gas không nằm ở máy chủ.

## Cấu hình

Biến môi trường, đọc từ `server/.env`. Thiếu biến bắt buộc thì máy chủ dừng và báo lỗi. Mất broker thì máy chủ tự nối lại và từ chối lệnh trong lúc đó.

| Biến | Bắt buộc | Ý nghĩa |
|---|---|---|
| `MQTT_URL`, `MQTT_USERNAME`, `MQTT_PASSWORD` | có | Broker và tài khoản |
| `DATABASE_URL` | có | PostgreSQL |
| `PORT` | không | Mặc định 3000 |
| `ACCESS_PIN` | không | PIN ban đầu, 4 đến 32 ký tự. Để trống là không khóa |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | không | Bật thông báo đẩy, điền cả ba |
| `TLS_CERT_FILE`, `TLS_KEY_FILE` | không | Chạy HTTPS, điền cả hai |
| `TRUST_PROXY`, `REQUIRE_ACCESS_PIN` | không | Dùng khi deploy sau proxy |

## Nhận tin MQTT

- **state:** bỏ qua nếu thiết bị lạ hoặc nội dung không phải đối tượng JSON. Tin mới được lưu vào `readings` và đẩy xuống web. Tin retain (nhận lúc mới nối) chỉ cập nhật trạng thái, không lưu, không kích hoạt luật.
- **error:** ghi nhật ký mức `warning`.
- **cmd:** máy chủ nhớ lệnh mình vừa gửi trong 30 giây. Lệnh khác là do nguồn ngoài gửi thẳng vào broker, được ghi nhật ký "Nguồn ngoài (MQTT)".
- **node status và uptime:** cập nhật tình trạng bo mạch.

Trước khi gửi lệnh, máy chủ kiểm tra theo [mqtt-topics.md](mqtt-topics.md) và chỉ giữ trường hợp lệ.

## Chế độ

Đổi bằng web, `domisen/mode/set` hoặc quẹt thẻ. Máy chủ lưu chế độ, gửi `domisen/mode/state`, ghi nhật ký rồi gửi lệnh.

| Chế độ | Lệnh | Luật có sẵn tạm dừng |
|---|---|---|
| `home` Về nhà | Mở cửa (tự đóng sau 10 giây), màn hình "Chào mừng về nhà", đèn trần 80%, tắt đèn ngủ | |
| `sleep` Đi ngủ | Tắt đèn trần, đèn ngủ 20%, đóng cửa, màn hình "Chúc ngủ ngon" | Đèn theo ánh sáng |
| `guest` Tiếp khách | Đèn trần 100%, quạt 60%, màn hình "Xin chào quý khách" | |
| `away` Vắng nhà | Tắt đèn và quạt, đóng cửa, màn hình "Vắng nhà", bật chống trộm | Đèn theo ánh sáng, quạt theo nhiệt độ |

## Thẻ từ và chống trộm

- **Thẻ đã đăng ký:** ghi nhật ký và chuyển sang `home`.
- **Thẻ lạ:** ghi nhật ký mức `warning`, màn hình hiện "Thẻ không hợp lệ" 5 giây rồi trả lại chữ cũ, web cho đăng ký UID đó.
- **Chống trộm:** bắt đầu canh 10 giây sau khi vào `away`. Cửa sổ mở thì bật còi, cảnh báo và ghi nhật ký. Rời `away` thì tắt còi, trừ khi đang có gas.

## Luật tự động có sẵn

| Luật | Điều kiện | Hành động |
|---|---|---|
| Đèn theo ánh sáng (`autoLight`) | Trời chuyển tối / sáng | Bật đèn trần 80% / tắt |
| Quạt theo nhiệt độ (`autoFan`) | Từ 30 °C / dưới 29 °C | Bật quạt 100% / tắt |
| Thu giàn phơi (`autoClothesline`) | Trời bắt đầu mưa | Thu giàn phơi |

Ngưỡng và mức đổi được trên web. Luật chỉ tắt thiết bị do chính nó bật: người dùng đã can thiệp thì luật thôi giữ thiết bị đó.

## Luật tự tạo

Dạng "nếu mọi điều kiện đúng thì làm các việc", tối đa 5 điều kiện và 5 việc.

| Điều kiện | Ví dụ |
|---|---|
| Thiết bị | `{"type":"device","deviceId":"living/climate","field":"temp","op":">","value":30}` |
| Khung giờ | `{"type":"time","from":"22:00","to":"06:00"}` |
| Chế độ | `{"type":"mode","mode":"away"}` (thêm `"op":"!="` để loại trừ) |

| Việc | Ví dụ |
|---|---|
| Gửi lệnh | `{"type":"command","deviceId":"living/fan","command":{"on":true},"delaySeconds":60}` |
| Đổi chế độ | `{"type":"mode","mode":"sleep"}` |
| Báo tin | `{"type":"notify","message":"Nhà đang nóng","severity":"warning"}` |

- Luật chạy khi điều kiện **chuyển từ sai sang đúng**, tối đa một lần mỗi 2 giây. Điều kiện giờ được xét mỗi 30 giây.
- Luật mới tạo, vừa sửa hoặc lúc máy chủ khởi động chỉ ghi nhận hiện trạng, không chạy.
- Lệnh đang chờ `delaySeconds` mất khi sửa, xóa luật hoặc khởi động lại.
- **Hẹn giờ** trên web là một luật có khung giờ dài 1 phút và một lệnh.

## Cảnh báo và thông báo đẩy

Cảnh báo là tình trạng đang còn hiệu lực, hiện ở đầu trang.

| Cảnh báo | Bật khi |
|---|---|
| `gas` | `kitchen/gas` có `alarm: true` |
| `intrusion` | Đột nhập khi vắng nhà |
| `gas-demo` | Bật nút giả lập rò gas (bật còi và quạt hút bằng lệnh) |
| `node:<board>` | Bo mạch `offline`; quá 5 phút thì nâng lên mức `alarm` |
| `node-silent:<board>` | Bo mạch `online` nhưng 30 giây không gửi tin |
| `broker` | Máy chủ mất kết nối broker |

Cảnh báo mức `alarm` vừa bật, thiết bị mới đăng nhập và đổi PIN được gửi thông báo đẩy (Web Push). Trình duyệt cần HTTPS; iPhone cần thêm trang vào Màn hình chính. Máy chủ chỉ nhận địa chỉ đăng ký của dịch vụ push từ các trình duyệt phổ biến.

## Truy cập và bảo mật

Khi có `ACCESS_PIN`, mọi `/api/*` và `/ws` cần token, trừ `/api/health`, `/api/auth`, `/api/login`.

- Đăng nhập bằng PIN nhận token ký HMAC-SHA256, hạn 30 ngày. Gửi qua `Authorization: Bearer`, WebSocket dùng `?token=`.
- Sai 5 lần thì địa chỉ đó bị khóa 60 giây. Tổng 30 lần sai trong 10 phút thì khóa mọi lượt đăng nhập.
- Mỗi trình duyệt là một phiên, xem và đăng xuất từ xa được. Thiết bị mới được ghi nhật ký và thông báo.
- Đổi PIN trên web (4 đến 12 chữ số) lưu dạng băm scrypt và đăng xuất các thiết bị khác. Quên PIN: đổi `ACCESS_PIN` rồi khởi động lại.

## API

Lỗi trả `{"error":"..."}` bằng tiếng Việt.

| Đường dẫn | Chức năng |
|---|---|
| `GET /api/health`, `GET /api/auth` | Tình trạng máy chủ, có cần PIN không |
| `POST /api/login` | `{"pin","device"}` → `{"token"}` |
| `POST /api/pin` | `{"current","next"}`: đổi PIN |
| `GET /api/sessions`, `PUT`, `DELETE /api/sessions/<id>` | Xem, đổi tên, đăng xuất thiết bị |
| `GET /api/devices`, `GET /api/state` | Danh sách thiết bị, trạng thái hiện tại |
| `POST /api/devices/<phòng>/<thiết-bị>/cmd` | Gửi lệnh: `202`, `400` lệnh sai, `503` mất broker |
| `GET`, `POST /api/mode` | Xem, đổi chế độ |
| `GET`, `POST /api/cards`, `DELETE /api/cards/<uid>` | Quản lý thẻ |
| `GET`, `POST /api/rules`, `PUT`, `DELETE /api/rules/<id>` | Luật tự tạo |
| `GET /api/rules/fields` | Trường dùng làm điều kiện |
| `GET`, `PUT /api/settings/rules` | Cài đặt luật có sẵn |
| `GET /api/events?limit=&before=` | Nhật ký, mới nhất trước |
| `GET /api/history?device=&field=&minutes=` | Số đo trung bình theo khoảng |
| `GET /api/climate/history?minutes=` | Nhiệt độ và độ ẩm |
| `GET /api/push/key`, `POST /api/push/subscribe`, `unsubscribe`, `test` | Thông báo đẩy (khi có `VAPID_*`) |
| `POST /api/demo/gas` | `{"on":true}`: giả lập rò gas |

Gửi lệnh hoặc đổi chế độ bằng giọng nói thì thêm `?via=voice`. Máy chủ cũng phục vụ trang web (`/`), `/sw.js` và `/icons/<tên>`.

## WebSocket `/ws`

Chỉ máy chủ gửi; web ra lệnh qua REST. Mỗi tin có `type`:

| `type` | Nội dung |
|---|---|
| `snapshot` | Toàn bộ trạng thái, gửi ngay khi kết nối |
| `device` | Trạng thái mới của một thiết bị |
| `node` | Tình trạng bo mạch và uptime |
| `event` | Dòng nhật ký mới |
| `alerts` | Danh sách cảnh báo |
| `mode` | Chế độ mới |
| `card` | Có người quẹt thẻ |

## Dữ liệu

File `server/migrations/*.sql` chạy tự động lúc khởi động. Đổi cấu trúc bảng thì thêm file mới.

| Bảng | Nội dung |
|---|---|
| `readings` | Trạng thái và số đo của thiết bị theo thời gian |
| `events` | Nhật ký: lệnh, cảnh báo, thẻ, chế độ, luật, đăng nhập |
| `settings` | Chế độ, cài đặt luật, PIN đã băm |
| `rules` | Luật tự tạo |
| `cards` | Thẻ được phép |
| `sessions` | Thiết bị đang đăng nhập |
| `push_subscriptions` | Nơi nhận thông báo đẩy |
