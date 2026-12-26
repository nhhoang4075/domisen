# Quy ước MQTT

Mọi topic bắt đầu bằng `domisen/`, chữ thường không dấu, kebab-case. Nội dung là JSON, trừ topic của bo mạch.

## Topic

| Topic | Chiều | Retain | Ý nghĩa |
|---|---|---|---|
| `domisen/<phòng>/<thiết-bị>/state` | bo mạch → máy chủ | có (trừ đầu đọc thẻ) | Trạng thái hiện tại |
| `domisen/<phòng>/<thiết-bị>/cmd` | máy chủ → bo mạch | không | Lệnh điều khiển |
| `domisen/<phòng>/<thiết-bị>/error` | bo mạch → máy chủ | không | Lý do từ chối lệnh |
| `domisen/node/<board>/status` | bo mạch → máy chủ | có | `online` hoặc `offline` |
| `domisen/node/<board>/uptime` | bo mạch → máy chủ | không | Số giây từ lúc bật, 5 giây một lần |
| `domisen/node/<board>/ping` | tới bo mạch | không | Nội dung bất kỳ |
| `domisen/node/<board>/pong` | bo mạch gửi | không | Trả lại đúng nội dung của `ping` |
| `domisen/mode/set` | công cụ ngoài → máy chủ | không | Đổi chế độ |
| `domisen/mode/state` | máy chủ gửi | có | Chế độ hiện tại |

Topic đặt theo phòng và thiết bị, không theo bo mạch: chuyển thiết bị sang bo mạch khác thì topic không đổi.

## Quy tắc chung

- Mọi bản tin gửi ở QoS 0. Riêng bản tin last will (`offline`) ở QoS 1.
- Nối lại broker thì bo mạch gửi `online` và trạng thái của mọi thiết bị, trừ đầu đọc thẻ.
- Lệnh không hợp lệ thì thiết bị giữ nguyên và gửi `.../error`, ví dụ `{"error":"level phải là số nguyên từ 0 đến 100"}`.
- Cảm biến chỉ đọc: gửi lệnh vào sẽ nhận lỗi.
- Giá trị chưa đo được hoặc đọc lỗi là `null`.

## Thiết bị nhận lệnh

### Đèn và quạt chỉnh mức

`living/ceiling-light`, `bedroom/night-light`, `living/fan`. State: `{"on":true,"level":80}`, `level` từ 0 đến 100.

| Lệnh | Kết quả |
|---|---|
| `{"on":true}` | Bật ở mức đã nhớ (mặc định 100) |
| `{"on":false}` | Tắt, nhớ mức cũ |
| `{"level":40}` | Đặt mức 40 và bật |
| `{"on":true,"level":80}` | Bật ở mức 80 |
| `{"level":0}` | Tắt, giữ mức cũ |

- Đèn: PWM 5 kHz, 10 bit, bù gamma 2,2.
- Quạt: công suất đi tuyến tính từ mức tối thiểu 30% đến 100%. Khi đang đứng yên, quạt chạy hết công suất 500 ms rồi mới về mức đặt.
- Nút cảm ứng bật tắt đèn trần ngay trên bo mạch, đèn gửi state như khi nhận lệnh.

### Thiết bị bật tắt

`kitchen/exhaust-fan`, `house/alarm`. Lệnh và state: `{"on":true}` hoặc `{"on":false}`. Khởi động ở trạng thái tắt.

### Servo

Lệnh và state: `{"position":"<tên>"}`. Khởi động ở vị trí đầu tiên.

| Thiết bị | Vị trí (góc) |
|---|---|
| `entrance/door` | `closed` (0°), `open` (90°) |
| `balcony/clothesline` | `in` (90°), `out` (0°) |

Xung 50 Hz, độ rộng 0,5 đến 2,4 ms ứng với 0 đến 180°.

### Màn hình

`entrance/display`. Lệnh và state: `{"text":"Xin chào\nquý khách"}`.

- Tối đa 4 dòng ngăn bằng `\n`, mỗi dòng tối đa 16 ký tự, căn giữa màn hình.
- Chỉ nhận ASCII in được và chữ tiếng Việt dạng dựng sẵn (UTF-8 NFC).

## Cảm biến

| Thiết bị | State | Gửi |
|---|---|---|
| `living/climate` | `{"temp":29.4,"humidity":71}` | 10 giây một lần |
| `living/light-sensor` | `{"light_raw":2310,"dark":false}` | Khi `dark` đổi và 10 giây một lần |
| `balcony/rain` | `{"raining":false,"rain_raw":4095}` | Khi `raining` đổi và 10 giây một lần |
| `kitchen/gas` | `{"ppm_raw":830,"alarm":false}` | Khi `alarm` đổi và 5 giây một lần |
| `bedroom/window` | `{"open":true}` | Khi đổi |
| `living/wall-button` | `{"pressed":true}` | Khi đổi |
| `entrance/card-reader` | `{"uid":"A3F2197C"}` | Khi quẹt thẻ, không retain |

### Ngưỡng và cách đọc

Các giá trị `_raw` là số ADC từ 0 đến 4095, trung bình 8 mẫu, không phải đơn vị vật lý.

| Cảm biến | Lấy mẫu | Ngưỡng |
|---|---|---|
| Gas | 1 giây, bỏ 60 giây đầu để làm nóng | Báo động khi từ 1250, hết khi dưới 1100 |
| Ánh sáng | 1 giây | `dark` khi dưới 800, hết khi từ 1200. `light_raw` càng lớn càng sáng |
| Mưa | 250 ms | Mưa khi dưới 3300, hết khi từ 3800, giữ ổn định 1 giây mới đổi |
| Cửa sổ, nút chạm | liên tục | Chống nhiễu 50 ms |

Ở giữa hai ngưỡng thì giữ trạng thái cũ (ngưỡng có trễ). Trong 60 giây làm nóng, gas gửi `{"ppm_raw":null,"alarm":false}`.

`open: true` là cửa sổ mở; đứt dây cũng báo mở. UID thẻ là hex chữ hoa. Cùng một thẻ chỉ gửi lại sau khi rời đầu đọc hoặc sau 2 giây.

## An toàn gas

Chạy trên bo mạch `guard`, không cần máy chủ và chạy cả khi mất broker.

- `alarm` thành `true`: còi và quạt hút tự bật.
- Trong lúc có gas: lệnh tắt quạt hút bị từ chối (`{"error":"đang có gas, không tắt quạt hút được"}`). Lệnh tắt còi được nhận.
- `alarm` thành `false`: bỏ khóa, tắt cả còi và quạt hút.

## Chế độ

`domisen/mode/set` nhận `{"mode":"away"}` hoặc chữ `away`. Giá trị: `home`, `sleep`, `guest`, `away`. `domisen/mode/state` luôn là `{"mode":"..."}`. Ứng dụng web đổi chế độ qua API, không qua topic này.
