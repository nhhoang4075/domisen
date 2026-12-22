# Server: hành vi, API và dữ liệu

Server viết bằng Bun + TypeScript, nằm ở `server/`. Nó là **người dùng MQTT duy nhất ra lệnh** cho board (ngoài MQTTX khi thử tay):
nghe mọi topic của dự án, ghi nhớ trạng thái nhà, lưu số đo vào PostgreSQL, đẩy thay đổi xuống web qua WebSocket,
và chuyển lệnh từ web xuống board. Hợp đồng MQTT vẫn là `docs/mqtt-topics.md`; file này mô tả phần server thêm vào.
Code khác file này là lỗi của code (như luật trong `AGENTS.md`).

## Kiến trúc

Giống firmware: lõi thuần và adapter (xem `docs/architecture.md`).

| Thư mục | Chứa | Được import |
|---|---|---|
| `server/src/core` | Luật thuần: tên topic (`topics.ts`, một tên một nguồn), danh sách thiết bị (`devices.ts`), kiểm tra lệnh (`commands.ts`), trạng thái nhà (`house.ts`), cảnh báo (`alerts.ts`), các **port** (`ports.ts`: `Broker`, `Store`, `Clock`, `Timers`, `Logger`) | Chỉ code trong `core` |
| `server/src/services` | `Domisen` (như `Hub` của board): nhận tin, cập nhật trạng thái, lưu, ghi nhật ký, đẩy xuống web, gửi lệnh. Các phần tự động hóa (`FixedRules`...) gắn vào bằng `domisen.use(...)` | `core` |
| `server/src/adapters` | Cài đặt port: `MqttBroker` (MQTT.js), `PostgresStore` (Bun.SQL), bản giả `FakeBroker`, `MemoryStore`, `FakeClock` (đồng hồ và hẹn giờ, tua được) | `core`, thư viện ngoài |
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
| `ACCESS_PIN` | không | PIN dùng chung ban đầu, 4 đến 32 ký tự (đổi được trên web). Đặt thì web và API đòi nhập PIN (mục "Khóa truy cập"); để trống là không khóa và server ghi cảnh báo lúc khởi động. Đặt PIN quá ngắn thì server dừng |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | không | Điền cả ba để bật thông báo đẩy (mục "Thông báo đẩy"); điền một hoặc hai thì dừng và nói thiếu gì. Tạo cặp khóa bằng `bunx web-push generate-vapid-keys`. `VAPID_SUBJECT` là `mailto:<email liên hệ>` hoặc một địa chỉ `https:`. Khóa riêng không đưa lên git |
| `TLS_CERT_FILE`, `TLS_KEY_FILE` | không | Đường dẫn chứng chỉ và khóa (PEM). Điền cả hai thì server chạy HTTPS và WebSocket `wss` ở cùng cổng; điền một thì dừng. Cần khi cài dashboard lên điện thoại (`web/README.md`) |
| `TRUST_PROXY`, `REQUIRE_ACCESS_PIN` | không | Chỉ dùng khi deploy sau proxy (`.railway/README.vi.md`). `TRUST_PROXY=1` lấy IP khách từ `X-Real-IP` để khóa PIN đúng người; `REQUIRE_ACCESS_PIN=1` thì không có `ACCESS_PIN` server dừng |

## Khóa truy cập

Có `ACCESS_PIN` thì mọi đường dẫn `/api/*` và `/ws` đòi token, trừ `GET /api/health`, `GET /api/auth` và `POST /api/login`.
Trang web (`/`) và file app (`/sw.js`, `/icons/*`) vẫn mở để màn nhập PIN hiện được.

- Đăng nhập: `POST /api/login` với `{"pin":"..."}` trả `{"token":"..."}`. Gửi token ở tiêu đề `Authorization: Bearer <token>`; WebSocket gửi `?token=<token>` vì trình duyệt không đặt được tiêu đề cho WebSocket.
- Token có dạng `<hạn>.<phiên>.<chữ ký>`, sống 30 ngày, ký HMAC-SHA256 bằng khóa suy ra từ PIN. Server khởi động lại vẫn dùng được token cũ; đổi PIN thì mọi token cũ mất hiệu lực.
- Chống đoán PIN: một địa chỉ IP sai 5 lần liền thì bị khóa 60 giây (`429`, kèm tiêu đề `Retry-After`), đúng PIN cũng không vào được trong lúc khóa. Ngoài ra, 30 lần sai từ mọi địa chỉ trong 10 phút thì mọi lượt đăng nhập bị khóa cho tới khi hết cửa sổ đó (token đã cấp vẫn dùng được). Đếm sai nằm trong bộ nhớ, server khởi động lại thì về 0.
- Token nằm trong địa chỉ WebSocket nên có thể lọt vào log của proxy. Dùng HTTPS (`TLS_*`) khi mở ra ngoài mạng nhà.
- Không đặt PIN: không khóa, không có phiên, không đổi PIN được.

### Thiết bị đang đăng nhập

Mỗi trình duyệt là một **phiên** (bảng `sessions`): tên tự đặt theo trình duyệt (ví dụ "iPhone, Safari", trùng thì thêm số), IP lần dùng gần nhất, lúc tạo và lúc dùng cuối.

- Web giữ một mã thiết bị ngẫu nhiên trong `localStorage` và gửi kèm khi đăng nhập (`device`, 32 ký tự hex). Server chỉ lưu bản băm. Cùng mã thì dùng lại phiên cũ; mã mới là **thiết bị mới**: ghi nhật ký mức `warning` và gửi thông báo đẩy.
- Đăng xuất một thiết bị (xóa phiên) thì token của nó mất hiệu lực ngay, WebSocket của nó bị đóng và đăng ký thông báo đẩy của nó bị xóa.
- Danh sách ghi "Đang sử dụng" khi thiết bị đang có WebSocket mở (`online`), còn lại là "Lần cuối ...".
- Tên máy do trình duyệt tự khai nên giả được; phiên phân biệt máy chứ không phân biệt người.

### Đổi PIN

`POST /api/pin` `{"current":"...","next":"..."}`: cần đúng PIN hiện tại (đếm sai chung với đăng nhập), PIN mới 4 đến 12 chữ số. Đổi xong: gửi thông báo đẩy, **đăng xuất mọi thiết bị khác** (kể cả đăng ký thông báo không gắn với phiên nào), trả token mới cho thiết bị đang dùng.

PIN đổi trên web được lưu dạng băm (scrypt) ở bảng `settings` (khóa `access-pin`) và thay cho `ACCESS_PIN`. Khóa ký token trộn cả `ACCESS_PIN`, nên chỉ đọc được database thì không tự tạo được token (PIN ngắn vẫn có thể bị dò ngoại tuyến). **Quên PIN:** đổi giá trị `ACCESS_PIN` rồi khởi động lại server, giá trị mới có hiệu lực và PIN lưu trên web bị bỏ qua.

## Thông báo đẩy

Báo động hiện về điện thoại (Web Push) kể cả khi không mở trang. Cần `VAPID_*` (mục "Cấu hình"), trang mở bằng HTTPS hoặc `localhost`, và trên iPhone phải thêm Domisen vào Màn hình chính (iOS 16.4 trở lên). Không đặt `VAPID_*` thì tính năng tắt và web hiện "Máy chủ chưa bật thông báo đẩy".

- Thiết bị bật thông báo ở tab Cài đặt; trình duyệt đưa `endpoint` và khóa, server lưu ở bảng `push_subscriptions` kèm phiên đăng nhập.
- Ngoài báo động, server còn gửi thông báo khi **có thiết bị mới đăng nhập** và khi **PIN bị đổi**.
- Server gửi khi một cảnh báo mức `alarm` **vừa bật** (gas, đột nhập, board mất kết nối hơn 5 phút...), mỗi lần bật gửi một lần; tắt rồi bật lại thì gửi lại. Cảnh báo mức `warning` chỉ hiện trên web. Cảnh báo đã có sẵn lúc server khởi động không bị gửi lại.
- Nội dung gửi là JSON `{"title","body","tag"}`: `tag` là `id` cảnh báo, cùng `tag` thì thông báo mới thay thông báo cũ.
- Thiết bị đã hủy đăng ký (dịch vụ push trả `404` hoặc `410`) bị xóa khỏi bảng. Lỗi khác (mạng, `429`, `5xx`) chỉ ghi log, giữ lại.
- Chỉ nhận `endpoint` `https` của dịch vụ push trình duyệt: `fcm.googleapis.com` (Chrome, Edge, Android), `*.push.services.mozilla.com` (Firefox), `*.notify.windows.com`, `*.push.apple.com` (Safari, iOS). Không nhận địa chỉ khác để server không bị dùng gọi tới địa chỉ tùy ý.
- Thư viện: `web-push` 4.0.0 (https://github.com/web-push-libs/web-push). Code: `server/src/adapters/webpush.ts`, `server/src/services/pushNotifier.ts`, `server/src/core/push.ts`; service worker nhận tin ở `web/public/sw.js`.

## Nhận tin MQTT

Server đăng ký `domisen/#` mỗi lần nối broker.

- **`<phòng>/<thiết-bị>/state`**: nội dung phải là đối tượng JSON, thiết bị phải có trong bảng "Danh sách thiết bị" của `docs/mqtt-topics.md`; khác thì bỏ qua (ghi log). State mới ghi vào trạng thái nhà và đẩy xuống web.
  - Tin **retain** (broker gửi lại lúc server mới nối) chỉ cập nhật trạng thái, **không** lưu thành số đo mới, không ghi nhật ký và không coi là thay đổi (luật tự động không chạy theo tin cũ).
  - Tin mới thì lưu một dòng vào bảng `readings`.
- **`<phòng>/<thiết-bị>/error`**: ghi nhật ký mức `warning`, ví dụ "Quạt phòng khách báo lỗi: level phải là số nguyên từ 0 đến 100".
- **`<phòng>/<thiết-bị>/cmd`**: lệnh server vừa gửi (cùng topic, cùng nội dung, trong 30 giây) thì bỏ qua. Lệnh khác là do nơi khác gửi thẳng vào broker (ví dụ MQTTX): ghi nhật ký mức `warning` "Nguồn ngoài (MQTT): ...". Tin retain bỏ qua.
- **`node/<board>/status`**: nội dung chữ thường `online` hoặc `offline`. `offline` thì bật cảnh báo `node:<board>` mức `warning`; `online` hoặc có uptime thì xóa. Đổi trạng thái (không tính retain) thì ghi nhật ký.
- **`node/<board>/uptime`**: số giây, cập nhật trong bộ nhớ và đẩy xuống web, không lưu. Có uptime nghĩa là board đang online.

## Nhật ký (bảng `events`)

| `kind` | Khi nào | Mức |
|---|---|---|
| `gas` | `kitchen/gas` đổi `alarm` (lần đầu chỉ ghi khi `alarm` là `true`) | `alarm` khi có gas, `info` khi hết |
| `node` | Board đổi `online`/`offline` | `warning` khi mất, `info` khi nối |
| `device` | `bedroom/window` đổi `open`, `entrance/door` đổi `position`, `living/wall-button` được chạm (không tính lần đầu) | `info` |
| `device-error` | Board gửi `.../error` | `warning` |
| `command` | Máy chủ gửi lệnh, kèm nguồn: tên máy (thêm "(giọng nói)" nếu ra lệnh bằng giọng), `Web` khi không khóa PIN, `Luật`, `Chế độ`, `An ninh`, `Máy chủ`. Lệnh từ ngoài server là `Nguồn ngoài (MQTT)` | `info`; `warning` |
| `admin` | Thêm, xóa thẻ; thêm, sửa, bật, tắt, xóa luật; đổi luật có sẵn; giả lập gas; đổi tên, đăng xuất thiết bị. Kèm tên thiết bị | `info` |
| `login` | Thiết bị mới đăng nhập; đổi PIN | `warning` |
| `mode` | Đổi chế độ | `info` |
| `card` | Quẹt thẻ; `data` có `uid` và `name` (tên thẻ, chỉ khi thẻ đã đăng ký), web dùng để hiện "ai về lúc nào" | `info` thẻ đúng, `warning` thẻ lạ |
| `intrusion` | Đột nhập khi vắng nhà; bật `away` lúc cửa sổ mở | `alarm`; `warning` |
| `rule` | Luật người dùng chạy; luật không gửi được lệnh | `info`; `warning` |
| `rule-notify` | Việc "báo tin" của luật người dùng | Mức người dùng chọn |

## Cảnh báo

Cảnh báo là thứ đang còn hiệu lực, hiện ở đầu dashboard, khác nhật ký (đã xảy ra). Mỗi cảnh báo có `id`, `severity`, `message`, `since`.

| `id` | Bật khi | Tắt khi |
|---|---|---|
| `gas` (`alarm`) | State `kitchen/gas` có `alarm: true`, kể cả tin retain | `alarm: false` |
| `node:<board>` (`warning`) | `status` là `offline` | `online` hoặc có uptime |
| `node-silent:<board>` (`warning`) | Board đang `online` mà hơn 30 giây không gửi tin nào (board gửi uptime 5 giây một lần), có thể đã treo trong lúc broker chưa báo offline | Board gửi tin trở lại, hoặc chuyển `offline` |
| `node:<board>` (`alarm`) | Như dòng `node:<board>` ở trên nhưng board đã `offline` hơn 5 phút: cùng `id`, nâng từ `warning` lên `alarm` và ghi một dòng nhật ký `node` | `online` hoặc có uptime |
| `intrusion` (`alarm`) | Đột nhập khi đang canh chống trộm | Rời `away` |
| `gas-demo` (`alarm`) | `POST /api/demo/gas` `{"on":true}` | `{"on":false}` |
| `broker` (`warning`) | Máy chủ mất kết nối broker MQTT (kể cả lần nối đầu thất bại) | Nối lại được |

Việc canh board (`server/src/services/boardWatch.ts`) xét mỗi 10 giây. Đếm 5 phút `offline` bắt đầu từ lúc server nhận tin `offline` (nếu server vừa khởi động thì từ lúc khởi động, vì tin `offline` được broker giữ lại).

## Luật tự động cố định

Chạy trong `services/fixedRules.ts`. Đây là luật **tiện nghi** nên nằm ở server (đổi không phải nạp lại board); luật an toàn gas vẫn ở board.
Luật chỉ chạy theo **tin mới**: tin retain lúc server mới nối không làm luật hành động.
Lệnh do luật gửi ghi nhật ký với nguồn `Luật` và tên luật, ví dụ "Luật (trời tối): Đèn trần: bật, mức 80%".

| Luật (khóa cài đặt) | Khi nào | Làm gì |
|---|---|---|
| Trời tối (`autoLight`) | `living/light-sensor` đổi sang `dark: true` | Đèn trần đang tắt thì bật `{"on":true,"level":<level>}` |
| | `dark` đổi lại thành `false` (trời sáng) | Tắt đèn trần, **chỉ khi chính luật đã bật nó** |
| Nóng (`autoFan`) | `living/climate` có `temp >= onAtOrAbove` | Quạt đang tắt thì bật `{"on":true,"level":<level>}` |
| | `temp < offBelow` | Tắt quạt, **chỉ khi chính luật đã bật nó** |
| Trời mưa (`autoClothesline`) | `balcony/rain` đổi `raining` sang `true` | Giàn phơi chưa ở trong thì `{"position":"in"}`. Tạnh không tự đưa ra |

**Luật không giành quyền của người dùng.** Đèn trần hoặc quạt do luật bật mà người dùng ra lệnh khác (từ web, từ chế độ), hoặc thiết bị bị tắt bằng cách khác (nút chạm trên tường, MQTTX), thì luật thôi giữ thiết bị đó và không tự tắt nữa. Thiết bị người dùng tự bật thì luật không bao giờ tự tắt.
`temp` là `null` (cảm biến lỗi) thì luật quạt không làm gì.

Cài đặt mặc định (lưu ở bảng `settings`, khóa `fixed-rules`; đổi trên web hoặc qua API):

| Khóa | Mặc định | Giới hạn |
|---|---|---|
| `autoLight.enabled`, `autoFan.enabled`, `autoClothesline.enabled` | `true` | |
| `autoLight.level` | `80` | 1 đến 100 |
| `autoFan.onAtOrAbove` | `30` (°C) | 0 đến 60 |
| `autoFan.offBelow` | `29` (°C) | 0 đến 60, phải nhỏ hơn `onAtOrAbove` để quạt không bật tắt liên tục |
| `autoFan.level` | `100` | 1 đến 100 |

Mẹo demo (theo kế hoạch): đặt `onAtOrAbove` chỉ cao hơn nhiệt độ phòng khoảng 1°C để hà hơi vào DHT22 là quạt chạy.

## Chế độ

`services/modes.ts`. Đổi chế độ bằng web (`POST /api/mode`), bằng MQTT (`domisen/mode/set`, xem `docs/mqtt-topics.md`) hoặc quẹt thẻ.
Mỗi lần đổi: lưu vào `settings` (khóa `mode`), gửi `domisen/mode/state` `{"mode":"..."}` (retain), ghi nhật ký, rồi gửi lệnh của chế độ (nguồn `Chế độ`).
Chọn lại chế độ đang ở thì làm lại từ đầu. Lúc khởi động server chỉ đọc chế độ đã lưu và gửi `mode/state`, không gửi lệnh thiết bị. Chưa lưu thì là `home`.

| Chế độ | Lệnh gửi | Luật cố định tạm dừng |
|---|---|---|
| `home` Về nhà | Cửa `open` (tự `closed` sau **10 giây** nếu người dùng không tự điều khiển cửa), màn hình "Chào mừng\nvề nhà", đèn trần bật 80, đèn ngủ tắt | |
| `sleep` Đi ngủ | Đèn trần tắt, đèn ngủ bật 20, cửa `closed`, màn hình "Chúc ngủ ngon" | `autoLight` (đi lại ban đêm không bật đèn trần) |
| `guest` Tiếp khách | Đèn trần bật 100, quạt bật 60, màn hình "Xin chào\nquý khách" | |
| `away` Vắng nhà | Tắt đèn trần, đèn ngủ, quạt; cửa `closed`, màn hình "Vắng nhà"; bật chống trộm | `autoLight`, `autoFan` |

Thiết bị không có trong cột lệnh thì giữ nguyên. Thời gian và mức sáng là hằng số trong `core/modes.ts`.

## Thẻ từ

Thẻ được phép lưu ở bảng `cards` (thêm, xóa trên web hoặc `POST/DELETE /api/cards`). Khi board gửi `entrance/card-reader/state` `{"uid":"..."}`:

- **Thẻ đã đăng ký:** ghi nhật ký `Quẹt thẻ đã đăng ký "<tên>" ở cửa` rồi vào chế độ `home` (mở cửa, bật đèn...). Đang `away` thì thôi canh chống trộm.
- **Thẻ lạ:** ghi nhật ký mức `warning`, nhớ UID để web hiện nút "Dùng UID này", màn hình cửa hiện "Thẻ không\nhợp lệ" **5 giây** rồi trả lại chữ cũ. Không mở cửa.
- Web nhận tin WebSocket `card` mỗi lần quẹt.

## Chống trộm

Bật khi vào `away`, bắt đầu canh sau **10 giây** (để người trong nhà kịp ra; hằng số `ARM_DELAY_SECONDS`).
Trong lúc canh, `bedroom/window` đổi sang `open: true` thì: bật còi `house/alarm`, bật cảnh báo `intrusion` mức `alarm`
(ví dụ "Đột nhập khi vắng nhà: cửa sổ phòng ngủ mở") và ghi nhật ký mức `alarm`.
Bật `away` khi cửa sổ đang mở thì ghi nhật ký nhắc. Rời `away` (chọn chế độ khác hoặc quẹt thẻ đúng) thì thôi canh, xóa cảnh báo và tắt còi,
**trừ khi đang có gas** (còi lúc đó là của quy tắc an toàn trên board).

## Luật người dùng tạo

Người dùng tạo luật trên web dạng "Nếu <mọi điều kiện đúng> thì <làm các việc>". Lưu ở bảng `rules`.
Code: `server/src/core/userRules.ts` (kiểm tra, đánh giá) và `server/src/services/userRules.ts` (chạy).

Một luật có 1 đến 5 điều kiện (nối bằng VÀ) và 1 đến 5 việc. Cần ít nhất một điều kiện thiết bị hoặc giờ.

| Điều kiện | Ví dụ | Ghi chú |
|---|---|---|
| Thiết bị | `{"type":"device","deviceId":"living/climate","field":"temp","op":">","value":30}` | `op`: `>` `>=` `<` `<=` `==` `!=`. Trường đúng/sai và chữ chỉ dùng `==`, `!=`. Danh sách trường: `GET /api/rules/fields`. Chưa có số đo hoặc cảm biến lỗi (`null`) thì coi là sai |
| Khung giờ | `{"type":"time","from":"22:00","to":"06:00"}` | Đúng từ `from` đến trước `to`, theo giờ máy chạy server. `to` nhỏ hơn `from` là qua nửa đêm |
| Chế độ | `{"type":"mode","mode":"away"}` | Dùng để lọc thêm, ví dụ "chỉ khi vắng nhà". Thêm `"op":"!="` để loại trừ ("khi không vắng nhà"); không ghi `op` là `==` |

| Việc | Ví dụ | Ghi chú |
|---|---|---|
| Gửi lệnh | `{"type":"command","deviceId":"living/fan","command":{"on":true,"level":80},"delaySeconds":0}` | Lệnh kiểm tra như lệnh từ web. `delaySeconds` 0 đến 86400: gửi sau bấy nhiêu giây |
| Đổi chế độ | `{"type":"mode","mode":"sleep"}` | Như bấm nút chế độ |
| Báo tin | `{"type":"notify","message":"Nhà đang rất nóng","severity":"warning"}` | Ghi một dòng nhật ký `rule-notify`, web hiện thông báo |

Cách chạy:

- Luật chạy khi điều kiện **chuyển từ sai sang đúng**, không chạy lại khi điều kiện vẫn đúng. Ví dụ "nóng hơn 30°C thì bật quạt" chạy một lần lúc vượt 30°C, xuống dưới rồi vượt lại mới chạy lần nữa.
- Luật mới tạo, sửa, hoặc server mới khởi động: ghi nhận điều kiện hiện tại mà không chạy. Tin retain lúc mới nối broker cũng không làm luật chạy.
- Xét lại khi thiết bị báo state mới, khi đổi chế độ, và mỗi 30 giây (cho điều kiện giờ).
- Một luật chạy tối đa một lần mỗi 2 giây, để hai luật không bật tắt qua lại mãi.
- Lệnh hẹn giờ vẫn gửi dù điều kiện đã hết đúng (ví dụ "cửa mở thì bật đèn, 60 giây sau tắt"). Sửa, tắt hoặc xóa luật thì hủy lệnh đang chờ. Server khởi động lại thì lệnh đang chờ mất.
- **Hẹn giờ** không có bảng hay API riêng: web tạo một luật có đúng một điều kiện khung giờ dài 1 phút (ví dụ `22:00` đến `22:01`) và một việc gửi lệnh, nên luật chạy một lần mỗi ngày lúc khung giờ vừa đến (xét mỗi 30 giây). Hẹn đúng phút đang chạy thì từ ngày mai mới chạy, vì luật mới tạo chỉ ghi nhận điều kiện hiện tại. Web không cho hẹn giờ còi báo động, và cửa chính chỉ cho hẹn đóng.
- Luật người dùng chạy cùng luật cố định. Hai luật đụng cùng thiết bị thì lệnh gửi sau thắng; người dùng nên tắt luật cố định tương ứng trong cài đặt.

## Giả lập rò gas (demo)

Kế hoạch cho phép dùng nút "giả lập rò gas" nếu không được dùng bật lửa gas khi demo. `POST /api/demo/gas` `{"on":true}`: bật cảnh báo `gas-demo`
("Giả lập rò gas (demo)"), ghi nhật ký, bật còi và quạt hút bằng lệnh MQTT. `{"on":false}` xóa cảnh báo và tắt cả hai.
Đây là lệnh từ server, **không** phải quy tắc an toàn của board: không chạy khi mất mạng và không khóa quạt hút như gas thật.

## Kiểm tra lệnh

Trước khi gửi `.../cmd`, server kiểm tra lệnh theo đúng mục của từng loại thiết bị trong `docs/mqtt-topics.md` (board vẫn tự kiểm tra lại).
Lệnh hợp lệ chỉ giữ các trường board hiểu. Chữ cho OLED được chuẩn hóa về dạng dựng sẵn (NFC) vì board từ chối chữ tổ hợp.
Lệnh gửi **không retain**. Mất broker thì từ chối lệnh (HTTP 503) thay vì để lệnh xếp hàng rồi chạy muộn.

## API REST

Mọi lỗi trả JSON `{"error":"..."}` tiếng Việt. Khi server có `ACCESS_PIN`, mọi đường dẫn dưới đây (trừ ba đường ghi "Không cần token") trả `401` nếu thiếu hoặc sai token.

| Phương thức, đường dẫn | Trả về |
|---|---|
| `GET /api/health` | `{"ok":true,"broker":true}` (`broker`: đang nối broker không). Không cần token |
| `GET /api/auth` | `{"required":true}`: server có đòi PIN không. Không cần token |
| `POST /api/login` | `{"pin":"...","device":"<32 ký tự hex>"}` → `{"token":"..."}`. `401` PIN sai; `409` thiết bị vừa bị đăng xuất trong lúc đăng nhập; `429` bị khóa tạm, xem mục "Khóa truy cập". Không cần token |
| `POST /api/pin` | `{"current","next"}` → `{"token","complete"}` (`complete` là `false` khi còn thiết bị cũ chưa xóa được). `403` PIN hiện tại sai; `429` bị khóa tạm; `400` PIN mới không hợp lệ; `409` server không đặt `ACCESS_PIN` |
| `GET /api/sessions` | `{"sessions":[{"id","name","ip","createdAt","lastSeenAt","current","online"}]}` |
| `PUT /api/sessions/<id>` | `{"name":"..."}` (1 đến 40 ký tự): đổi tên thiết bị. `404` nếu không có |
| `DELETE /api/sessions/<id>` | Đăng xuất thiết bị đó. `404` nếu không có |
| `GET /api/devices` | `{"rooms":{...},"devices":[...]}`: danh sách thiết bị (id, số, tên, board, loại) |
| `GET /api/state` | Ảnh chụp trạng thái: `devices` (state và lúc nhận), `nodes`, `alerts` |
| `POST /api/devices/<phòng>/<thiết-bị>/cmd` | Thân là lệnh như trong `docs/mqtt-topics.md`. `202` `{"ok":true,"command":{...}}`; `400` lệnh sai; `503` mất broker |
| `GET /api/push/key` | `{"publicKey":"..."}`: khóa công khai VAPID cho trình duyệt đăng ký. `404` nếu máy chủ chưa cấu hình `VAPID_*` (khi đó các đường `/api/push/*` khác không có) |
| `POST /api/push/subscribe` | Thân là `PushSubscription.toJSON()` của trình duyệt (`endpoint`, `keys.p256dh`, `keys.auth`). `201`; `400` nếu `endpoint` không phải của dịch vụ push trình duyệt hoặc khóa sai dạng. Đăng ký lại cùng `endpoint` thì cập nhật khóa |
| `POST /api/push/unsubscribe` | `{"endpoint":"..."}` → `{"ok":true,"removed":true}`; `removed` là `false` nếu không có |
| `POST /api/push/test` | Gửi một thông báo thử tới mọi thiết bị đã bật → `{"ok":true,"delivered":1}` (số thiết bị nhận được) |
| `GET /api/events?limit=50&before=<id>` | Nhật ký mới nhất trước. `limit` 1 đến 500, `before` để xem trang cũ hơn |
| `GET /api/settings/rules` | Cài đặt luật tự động cố định |
| `PUT /api/settings/rules` | Thân là một phần cài đặt, ví dụ `{"autoFan":{"onAtOrAbove":28,"offBelow":27}}`. Trả cài đặt mới; `400` nếu khóa lạ, sai kiểu hoặc ngoài giới hạn |
| `GET /api/mode` | `{"mode":"home","modes":[{"id","label"}]}` |
| `POST /api/mode` | `{"mode":"sleep"}`. `202`; `400` nếu chế độ lạ |
| `GET /api/cards` | `{"cards":[{"uid","name","createdAt"}],"lastUnknown":{"uid","at"} hoặc null}` |
| `POST /api/cards` | `{"uid":"A3F2197C","name":"Thẻ của Hoàng"}`: thêm hoặc đổi tên. `uid` hex 4 đến 20 ký tự (đổi sang chữ hoa), `name` 1 đến 40 ký tự. `201` |
| `DELETE /api/cards/<uid>` | `200`; `404` nếu không có |
| `GET /api/rules` | `{"rules":[{"id","name","enabled","conditions","actions","createdAt"}]}` |
| `POST /api/rules` | Thân `{"name","enabled","conditions","actions"}` (xem mục "Luật người dùng tạo"). `201` trả luật đã lưu; `400` kèm lý do |
| `PUT /api/rules/<id>` | Thay cả luật. `200`; `400`; `404` |
| `DELETE /api/rules/<id>` | `200`; `404` |
| `GET /api/rules/fields` | `{"devices":[{"deviceId","label","fields":{"temp":"number"}}]}`: trường dùng làm điều kiện được |
| `POST /api/demo/gas` | `{"on":true}` hoặc `{"on":false}`. `202` |
| `GET /api/climate/history?minutes=60` | `[{"at","temp","humidity"}]` trung bình theo khoảng, cũ trước. `minutes` 5 đến 10080; mỗi điểm rộng `max(10, ceil(minutes*60/360))` giây (khoảng 360 điểm) |
| `GET /api/history?device=kitchen/gas&field=ppm_raw&minutes=60` | `[{"at","value"}]` trung bình theo khoảng, cùng cách chia khoảng với `/api/climate/history`. Chỉ nhận năm cặp: `living/climate` `temp` và `humidity`, `kitchen/gas` `ppm_raw`, `living/light-sensor` `light_raw`, `balcony/rain` `rain_raw` (cặp khác trả `400`). Khoảng không có số đo thì không có điểm |

`POST .../cmd` và `POST /api/mode` nhận thêm `?via=voice` để nhật ký ghi là ra lệnh bằng giọng nói. Sự kiện do người dùng gây ra có `data.actor` `{"name","ip","sessionId"}`.

Ngoài API, server phục vụ trang web ở `/` và file của app trên điện thoại (`server/src/pwa.ts`): `GET /sw.js` (service worker, `Cache-Control: no-cache`)
và `GET /icons/<tên>` (biểu tượng trong `web/public/icons`, manifest trỏ tới đây).

## WebSocket `/ws`

Có `ACCESS_PIN` thì địa chỉ phải kèm `?token=<token>`, không thì `401`. Chỉ server gửi, web ra lệnh qua REST. Mỗi tin là JSON có `type`:

| `type` | Khi nào | Nội dung |
|---|---|---|
| `snapshot` | Ngay khi mở kết nối | Như `GET /api/state` (có thêm `mode`) |
| `device` | Có state mới (kể cả retain) | `deviceId`, `state`, `at` |
| `node` | Board đổi status hoặc gửi uptime | `board`, `node` (`status`, `uptime`, `at`: lúc status đổi, `lastSeen`: lần cuối nhận tin của chính board, `null` nếu chưa thấy; tin `offline` do broker gửi thay board nên không tính) |
| `event` | Có dòng nhật ký mới | `event` |
| `alerts` | Danh sách cảnh báo đổi | `alerts` (cả danh sách) |
| `mode` | Chế độ đổi | `mode` |
| `card` | Có người quẹt thẻ | `uid`, `known`, `name` (null nếu thẻ lạ), `at` |

Mất kết nối thì web tự nối lại và nhận `snapshot` mới.

## Dữ liệu (PostgreSQL)

Bảng tạo bằng các file `server/migrations/*.sql`, server tự chạy file chưa chạy lúc khởi động (ghi ở bảng `schema_migrations`).
Đổi cấu trúc bảng thì **thêm file mới**, không sửa file đã có.

| Bảng | Cột chính |
|---|---|
| `readings` | `device_id`, `state` (jsonb), `at`. Chỉ mục `(device_id, at)` |
| `events` | `at`, `kind`, `severity`, `device_id`, `message`, `data` (jsonb) |
| `settings` | `key`, `value` (jsonb) |
| `push_subscriptions` | `endpoint` (khóa chính), `p256dh`, `auth`, `created_at`, `session_id` (xóa theo phiên) |
| `sessions` | `id`, `name`, `ip`, `key_hash`, `created_at`, `last_seen_at` |
| `cards` | `uid` (hex chữ hoa), `name`, `created_at` |
| `rules` | `id`, `name`, `enabled`, `conditions` (jsonb), `actions` (jsonb), `created_at`, `updated_at` |
