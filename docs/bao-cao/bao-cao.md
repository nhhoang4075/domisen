# Báo cáo đồ án môn IoT: Nhà thông minh Domisen

> **Bản nháp.** Nội dung lấy từ kế hoạch (`docs/plan/ke-hoach.html`), tài liệu kỹ thuật trong `docs/` và code đã viết.
> Chỗ có dấu **[CẦN ĐIỀN]** là phần nhóm tự điền: tên, ảnh, video, số đo thật trên mô hình.
> Trước khi nộp, xóa hết các khung ghi chú này và đổi sang định dạng trường yêu cầu (Word hoặc PDF).

| | |
|---|---|
| Môn học | **[CẦN ĐIỀN]** tên môn, mã lớp |
| Giảng viên | **[CẦN ĐIỀN]** |
| Nhóm | **[CẦN ĐIỀN]** số nhóm |
| Thành viên | **[CẦN ĐIỀN]** họ tên, mã sinh viên từng người |
| Mã nguồn | **[CẦN ĐIỀN]** đường dẫn repo nếu được phép công khai |
| Video demo | **[CẦN ĐIỀN]** đường dẫn video |
| Ngày nộp | **[CẦN ĐIỀN]** |

## Mục lục

1. Giới thiệu
2. Yêu cầu và phạm vi
3. Kiến trúc hệ thống
4. Phần cứng và mô hình
5. Firmware trên ESP32
6. Giao thức MQTT
7. Server
8. Dashboard web
9. Kiểm thử
10. Kết quả
11. Hạn chế và hướng phát triển
12. Phân công
13. Tài liệu tham khảo

---

## 1. Giới thiệu

Domisen là mô hình một ngôi nhà 3 phòng có ban công, kích thước 40 × 30 cm, cao 14 cm, làm bằng xốp formex.
Ngôi nhà có 18 thiết bị (đèn, quạt, cửa, rèm, giàn phơi, cảm biến, còi, màn hình, đầu đọc thẻ) chia cho hai board ESP32.
Người dùng điều khiển nhà từ trang web trên máy tính hoặc điện thoại, bằng nút bấm, sơ đồ nhà hoặc giọng nói tiếng Việt.
Nhà tự phản ứng theo cảm biến (trời tối và có người thì bật đèn, nóng thì bật quạt, mưa thì thu giàn phơi),
có bốn chế độ một chạm, có chống trộm khi vắng nhà và báo rò gas.

Mục tiêu của đồ án:

- Có đủ bốn lớp của một hệ IoT: thiết bị, mạng, xử lý và lưu trữ, ứng dụng.
- Chức năng an toàn (báo gas) vẫn chạy khi mất WiFi hoặc server tắt.
- Phần mềm làm kỹ: luật tự động do người dùng tạo, nhật ký, biểu đồ, cập nhật trạng thái tức thì.

> **[CẦN ĐIỀN]** Ảnh toàn cảnh mô hình (chụp từ trên xuống và từ phía trước).
> `![Mô hình nhà Domisen](anh/mo-hinh.jpg)`

## 2. Yêu cầu và phạm vi

Kế hoạch chia làm hai mức. Mức cơ bản đủ để qua môn; mức nâng cao làm thêm để có nhiều tình huống demo.
Cả hai mức dùng cùng hai board, nên lên mức nâng cao chỉ là cắm thêm module.

| Mức | ESP32 guard (an ninh) | ESP32 comfort (tiện nghi) | Web |
|---|---|---|---|
| Cơ bản | Cửa servo, màn hình OLED ở cửa, cảm biến gas MQ-2, còi, quạt hút | Đèn trần chỉnh sáng, đèn ngủ, quạt, DHT22, quang trở, PIR, nút cảm ứng | Điều khiển, trạng thái tức thì, biểu đồ nhiệt độ, cảnh báo gas |
| Nâng cao | Đầu đọc thẻ RC522, công tắc từ cửa sổ | Rèm servo, vòng LED RGB, cảm biến mưa, giàn phơi servo | 4 chế độ, luật tự tạo, sơ đồ nhà bấm được, giọng nói, nhật ký |

Danh sách 18 thiết bị (số thứ tự giữ đúng như kế hoạch, không có số 18):

| # | Thiết bị | Linh kiện | Board |
|---|---|---|---|
| 1 | Đèn trần phòng khách | LED trắng siêu sáng | comfort |
| 2 | Đèn ngủ | LED vàng | comfort |
| 3 | Quạt phòng khách | Quạt 5V 40 mm qua module MOSFET | comfort |
| 4 | Nhiệt độ, độ ẩm | DHT22 | comfort |
| 5 | Ánh sáng | Module quang trở | comfort |
| 6 | Chuyển động | PIR HC-SR501 | comfort |
| 7 | Cửa chính | Servo SG90 | guard |
| 8 | Màn hình ở cửa | OLED 0,96″ | guard |
| 9 | Quạt hút bếp | Quạt 5V qua relay | guard |
| 10 | Còi báo động | Buzzer | guard |
| 11 | Khóa cửa bằng thẻ | RFID RC522 | guard |
| 12 | Cửa sổ phòng ngủ | Công tắc từ MC-38 | guard |
| 13 | Gas | MQ-2 | guard |
| 14 | Rèm | Servo SG90 | comfort |
| 15 | Đèn trang trí | Vòng LED WS2812 16 bóng | comfort |
| 16 | Mưa | Module cảm biến mưa | comfort |
| 17 | Giàn phơi | Servo SG90 | comfort |
| 19 | Nút cảm ứng trên tường | TTP223 | comfort |

> **[CẦN ĐIỀN]** Ghi rõ nhóm đã làm xong mức nào. Nếu có thiết bị nào bỏ hoặc thay (ví dụ quạt phòng khách đã đổi từ relay
> sang module MOSFET để chỉnh tốc độ), nói lý do ở đây.

## 3. Kiến trúc hệ thống

```mermaid
flowchart LR
  subgraph house["Mô hình nhà"]
    guard["ESP32 guard<br/>cửa, thẻ từ, OLED, gas, còi,<br/>quạt hút, cửa sổ"]
    comfort["ESP32 comfort<br/>đèn, quạt, DHT22, quang trở, PIR,<br/>rèm, đèn màu, mưa, giàn phơi, nút chạm"]
  end
  subgraph laptop["Laptop chạy hệ thống"]
    broker["Mosquitto<br/>broker MQTT"]
    server["Server Bun<br/>luật, chế độ, chống trộm,<br/>API REST, WebSocket"]
    db[("PostgreSQL")]
  end
  web["Dashboard web (React)"]

  guard <-- "WiFi, MQTT" --> broker
  comfort <-- "WiFi, MQTT" --> broker
  broker <-- "MQTT" --> server
  server <--> db
  server <-- "HTTP + WebSocket" --> web
```

Bốn lớp IoT:

| Lớp | Trong Domisen |
|---|---|
| Thiết bị | Hai ESP32 DevKit V1 cùng cảm biến và cơ cấu chấp hành |
| Mạng | WiFi; MQTT qua broker Mosquitto có tài khoản và mật khẩu |
| Xử lý, lưu trữ | Server viết bằng Bun + TypeScript; PostgreSQL 16 lưu số đo, nhật ký, cài đặt, thẻ, luật |
| Ứng dụng | Trang web React, server phục vụ cùng địa chỉ với API |

### 3.1. Nguyên tắc: việc an toàn xử lý ngay tại nhà

Khi có gas, board guard **tự** bật còi và quạt hút ngay, rồi mới báo lên server. Nó không chờ server ra lệnh.
Vì vậy mất WiFi hoặc server tắt thì chức năng an toàn vẫn chạy. Phần an ninh nằm riêng trên board guard,
nên board comfort bị treo hoặc đang nạp lại code cũng không ảnh hưởng.
Những việc tiện nghi (chế độ, hẹn giờ, luật người dùng) chạy trên server, vì đổi được mà không phải nạp lại board.

| Việc | Ở đâu | Vì sao |
|---|---|---|
| Có gas thì bật còi và quạt hút | Board guard | An toàn, chạy cả khi mất mạng |
| Nút cảm ứng bật tắt đèn trần | Board comfort | Dùng được khi mất mạng |
| Trời tối và có người thì bật đèn, nóng bật quạt, tối đóng rèm, mưa thu giàn phơi | Server | Chỉnh ngưỡng trên web, không nạp lại board |
| Chế độ Về nhà, Đi ngủ, Tiếp khách, Vắng nhà | Server | Một lệnh điều khiển thiết bị trên cả hai board |
| Quẹt thẻ | Board đọc UID, server kiểm tra thẻ | Danh sách thẻ sửa trên web |
| Chống trộm | Server | Nối cảm biến của board này với còi của board kia |
| Luật người dùng tạo | Server | Lưu trong PostgreSQL, sửa trên web |

### 3.2. Đường đi của một lệnh

```mermaid
sequenceDiagram
  participant W as Web
  participant S as Server
  participant B as Mosquitto
  participant C as ESP32 comfort
  W->>S: POST /api/devices/living/ceiling-light/cmd {"on":true}
  S->>S: kiểm tra lệnh
  S->>B: domisen/living/ceiling-light/cmd (không retain)
  S-->>W: 202, ghi nhật ký
  B->>C: lệnh
  C->>C: bật PWM
  C->>B: domisen/living/ceiling-light/state (retain)
  B->>S: state mới
  S-->>W: WebSocket: nút chuyển sang "Đang bật"
```

Web chỉ đổi giao diện khi board báo trạng thái mới, nên giao diện luôn khớp với thiết bị thật.

### 3.3. Thiết kế phần mềm: lõi và adapter

Cả firmware và server viết theo cùng một kiểu (ports and adapters):

- **Lõi** chứa luật thuần, không biết phần cứng hay thư viện mạng. Ví dụ: tính độ sáng có gamma, ngưỡng có trễ của cảm biến gas, kiểm tra lệnh, đánh giá luật người dùng.
- **Port** là giao diện lõi cần: gửi nhận MQTT, đồng hồ, PWM, cảm biến, cơ sở dữ liệu.
- **Adapter** cài đặt port bằng thứ thật (ESP32, MQTT.js, PostgreSQL) hoặc bằng bản giả để chạy test trên laptop.

Nhờ vậy gần như toàn bộ logic được kiểm thử tự động mà không cần board, và web dùng lại đúng hàm kiểm tra lệnh của server.

## 4. Phần cứng và mô hình

### 4.1. Nối dây

Bảng chân GPIO chính thức nằm ở `docs/gpio.md`. Sơ đồ nối dây từng board vẽ từ bảng đó:

![Sơ đồ nối dây board guard](../hinh/noi-day-guard.svg)

![Sơ đồ nối dây board comfort](../hinh/noi-day-comfort.svg)

> Hai sơ đồ trên nằm ở PR sơ đồ nối dây (#38). Nếu PR đó chưa gộp thì ảnh chưa hiện.
> **[CẦN ĐIỀN]** Thay hoặc bổ sung bằng sơ đồ Fritzing và ảnh chụp dây thật trong hộp kỹ thuật.

Quy ước nối dây theo kế hoạch:

- Màu dây cố định: đỏ là 5V, cam là 3,3V, đen là GND, màu khác là tín hiệu.
- Dán nhãn số thiết bị ở hai đầu dây; dây board guard và board comfort đi hai bó riêng.
- Mọi dây cắm bằng đầu dupont vào đế ra chân, không hàn chết, hỏng linh kiện nào rút ra thay.
- Servo, quạt, vòng LED và MQ-2 lấy 5V từ adapter, không lấy từ chân ESP32. Mọi GND nối chung.
- RC522, DHT22, quang trở, nút cảm ứng dùng 3,3V. Đầu ra MQ-2 (5V) qua cầu phân áp 2 × 10 kΩ trước khi vào GPIO35.

### 4.2. Nguồn điện

Adapter 5V 3A cấp cho cả mô hình. Ước tính theo kế hoạch: bình thường khoảng 1 A, lúc cao nhất khoảng 2,1 A.

| Thiết bị | Số lượng | Lúc cao nhất |
|---|---|---|
| ESP32 DevKit (khi phát WiFi) | 2 | 500 mA |
| Servo SG90 khi quay | 3 | 600 mA |
| Quạt 40 mm 5V | 2 | 300 mA |
| Cuộn hút relay | 1 đến 2 | 140 mA |
| MQ-2 (sợi đốt) | 1 | 150 mA |
| Vòng LED WS2812, giới hạn độ sáng 30% | 1 | 300 mA |
| Linh kiện nhỏ còn lại | | khoảng 120 mA |

Ba điều kiện để adapter 3A đủ: không quá 2 servo quay cùng lúc, giới hạn độ sáng vòng LED, gắn tụ 1000 µF tại cầu đấu
để ESP32 không khởi động lại khi servo quay.

> **[CẦN ĐIỀN]** Dòng đo thật bằng đồng hồ vạn năng lúc bình thường và lúc mọi thứ cùng chạy.

### 4.3. Mô hình

Ngôi nhà là một cái nắp đặt trên hộp kỹ thuật. Hai ESP32, relay, nguồn và dây nằm trong hộp; nhấc nhà lên là sửa được.
Từ dưới lên: đế 5 mm, hộp kỹ thuật cao 50 mm, sàn 5 mm, tường 80 mm. Sàn có 18 lỗ luồn dây; servo cửa và servo giàn phơi
treo dưới sàn, trục xuyên lên. Tấm sau của hộp gắn velcro, có khe để cắm USB nạp code từ bên ngoài.
Bảng cắt, vị trí từng linh kiện và trình tự lắp có trong kế hoạch, mục "Thiết kế mô hình".

> **[CẦN ĐIỀN]** Ảnh: hộp kỹ thuật lúc mở, từng phòng, cửa và đầu đọc thẻ, ban công và giàn phơi.
> Ghi những chỗ làm khác bản vẽ và lý do.

### 4.4. Chi phí

> **[CẦN ĐIỀN]** Bảng chi phí thật (linh kiện và vật liệu đã mua, giá, tổng, chia đầu người).
> Kế hoạch ước tính mức cơ bản 830k đến 1,29 triệu, mức nâng cao thêm 170k đến 280k.

## 5. Firmware trên ESP32

Viết bằng C++ trên PlatformIO (khung Arduino). Mã nguồn ở `firmware/src`, kiến trúc mô tả trong `docs/architecture.md`.

| Thư mục | Chứa |
|---|---|
| `shared/core` | Luật thuần (độ sáng, gamma, ngưỡng có trễ) và các port |
| `shared/protocol` | Tên topic, mã hóa và giải mã JSON |
| `shared/services` | `Hub` (đăng ký thiết bị, chuyển lệnh, báo trạng thái) và các lớp thiết bị: đèn chỉnh sáng, quạt chỉnh tốc độ, cảm biến, servo vị trí, đèn màu, màn hình, đầu đọc thẻ, `GasSafety` |
| `shared/adapters_esp32` | Adapter thật: MQTT qua WiFi, PWM, DHT22, WS2812, SSD1306, RC522 |
| `shared/adapters_fake` | Bản giả để test trên laptop |
| `guard/`, `comfort/` | Chỉ lắp ráp thiết bị của từng board |

Một số điểm kỹ thuật:

- **Báo gas có ngưỡng trễ.** MQ-2 đọc trung bình 8 mẫu mỗi giây, gửi số đo 5 giây một lần, chờ 60 giây cho sợi đốt nóng.
  Báo động khi giá trị thô vượt 1200 và chỉ tắt khi xuống dưới 1000, để giá trị dao động quanh ngưỡng không làm còi nhấp nháy.
  Ngưỡng chọn sau khi đo: không khí sạch khoảng 0 đến 30; xả gas bật lửa (không châm) lên tới khoảng 1485.
- **Ánh sáng** cũng dùng hai ngưỡng như vậy.
- **Lõi thuần được kiểm tra hai lần:** môi trường `native` không có `Arduino.h` nên lõi lỡ dính phần cứng sẽ biên dịch lỗi,
  và script `tools/check-purity.sh` kiểm tra thêm.
- **Last will:** mỗi board đăng ký tin `offline` với broker, mất kết nối thì broker tự báo, dashboard hiện dải vàng.

> **[CẦN ĐIỀN]** Đoạn ngắn về khó khăn gặp khi làm firmware (ví dụ đổi chân GPIO, buzzer thụ động, ADC khi bật WiFi) và cách giải quyết.

## 6. Giao thức MQTT

Hợp đồng đầy đủ ở `docs/mqtt-topics.md`. Mỗi thiết bị có kênh nhận lệnh và kênh báo trạng thái, đặt tên theo phòng và thiết bị.

| Topic | Hướng | Retain | Ý nghĩa |
|---|---|---|---|
| `domisen/<phòng>/<thiết-bị>/state` | board → server | có | Trạng thái hiện tại |
| `domisen/<phòng>/<thiết-bị>/cmd` | server → board | không | Lệnh điều khiển |
| `domisen/<phòng>/<thiết-bị>/error` | board → server | không | Lệnh sai, kèm lý do |
| `domisen/node/<board>/status` | board → server | có | `online` / `offline` |
| `domisen/mode/set`, `domisen/mode/state` | | không / có | Đổi chế độ, chế độ hiện tại |

Ví dụ:

| Việc | Topic | Nội dung |
|---|---|---|
| Web bật đèn trần 70% | `domisen/living/ceiling-light/cmd` | `{"on":true,"level":70}` |
| Board báo đã bật | `domisen/living/ceiling-light/state` | `{"on":true,"level":70}` |
| Số đo nhiệt độ, độ ẩm | `domisen/living/climate/state` | `{"temp":29.4,"humidity":71}` |
| Có gas | `domisen/kitchen/gas/state` | `{"ppm_raw":1485,"alarm":true}` |

Vì sao chọn như vậy:

- **State giữ lại (retain):** server hoặc web nối lại là có ngay trạng thái mới nhất, không phải chờ board gửi.
- **Lệnh không retain:** tránh trường hợp board khởi động lại rồi chạy lại một lệnh cũ.
- **Broker có mật khẩu:** người lạ cùng mạng không gửi lệnh được.

## 7. Server

Viết bằng Bun + TypeScript, mô tả chi tiết ở `docs/server.md`. Server nghe mọi topic của dự án, giữ trạng thái nhà,
lưu số đo vào PostgreSQL, đẩy thay đổi xuống web qua WebSocket, và chuyển lệnh từ web xuống board.

### 7.1. Luật tự động cố định

| Luật | Khi nào | Làm gì |
|---|---|---|
| Trời tối và có người | Trời tối và có chuyển động | Bật đèn trần 80%; hết chuyển động 3 phút thì tắt (chỉ khi chính luật đã bật) |
| Nóng | Nhiệt độ từ 30°C | Bật quạt; dưới 29°C thì tắt (chỉ khi chính luật đã bật) |
| Trời tối | Chuyển sang tối | Đóng rèm |
| Trời mưa | Bắt đầu mưa | Thu giàn phơi vào |

Ngưỡng chỉnh được trên web. Luật không giành quyền người dùng: thiết bị người dùng tự bật thì luật không tự tắt.
Luật chỉ chạy theo tin mới, không chạy theo tin retain lúc server vừa nối broker.

### 7.2. Chế độ một chạm

| Chế độ | Làm gì |
|---|---|
| Về nhà | Mở cửa (10 giây sau tự đóng), màn hình "Chào mừng về nhà", đèn trần 80%, mở rèm, đèn màu trắng ấm |
| Đi ngủ | Tắt đèn trần và đèn màu, bật đèn ngủ 20%, đóng rèm và cửa; tạm dừng luật bật đèn khi có người |
| Tiếp khách | Đèn trần 100%, mở rèm, quạt 60%, đèn màu ấm, màn hình "Xin chào quý khách" |
| Vắng nhà | Tắt hết, đóng rèm và cửa, bật chống trộm |

Quẹt thẻ đã đăng ký thì vào chế độ Về nhà. Thẻ lạ thì màn hình hiện "Thẻ không hợp lệ" 5 giây, ghi nhật ký cảnh báo, cửa không mở.

**Chống trộm:** vào Vắng nhà thì 10 giây sau mới bắt đầu canh (để người trong nhà kịp ra). Trong lúc canh, cửa sổ mở
hoặc có chuyển động thì bật còi, hiện dải đỏ trên dashboard và ghi nhật ký.

### 7.3. Luật người dùng tạo

Người dùng tạo luật dạng "Nếu (mọi điều kiện đúng) thì (làm các việc)" trên web, lưu ở bảng `rules`.

- Điều kiện: giá trị thiết bị (ví dụ nhiệt độ > 30), khung giờ (ví dụ 22:00 đến 06:00, qua nửa đêm được), chế độ hiện tại.
- Việc: gửi lệnh (có thể hẹn sau một số giây), đổi chế độ, báo tin.
- Luật chạy khi điều kiện **chuyển từ sai sang đúng**, không chạy lặp khi điều kiện vẫn đúng.
  Mỗi luật chạy tối đa một lần mỗi 2 giây, để hai luật không bật tắt qua lại mãi.
- Ví dụ trong kế hoạch: "Nếu sau 22:00 có chuyển động thì bật đèn 20%", "Bật đèn lúc 18:00, tắt quạt sau 30 phút".

### 7.4. Dữ liệu

| Bảng | Lưu |
|---|---|
| `readings` | Số đo cảm biến theo thời gian (vẽ biểu đồ) |
| `events` | Nhật ký: lệnh, chế độ, quẹt thẻ, gas, đột nhập, board mất kết nối, luật chạy |
| `settings` | Ngưỡng luật cố định, chế độ hiện tại |
| `cards` | Thẻ từ được phép |
| `rules` | Luật người dùng |

### 7.5. Chịu lỗi

- Thiếu cấu hình hoặc không nối được PostgreSQL thì dừng ngay, in lỗi rõ ràng.
- Mất broker thì không dừng: tự nối lại mỗi 2 giây, từ chối lệnh trong lúc mất kết nối (web báo lỗi thay vì im lặng).
- Tắt server (Ctrl+C) đóng luôn các kết nối WebSocket đang mở, nên tắt ngay kể cả khi dashboard đang mở.

## 8. Dashboard web

React 19 + TypeScript, server tự gói khi phục vụ trang (không cần Vite hay webpack). Chi tiết ở `web/README.md`.

| Thẻ | Có gì |
|---|---|
| Điều khiển | Sơ đồ nhà bấm được, thiết bị đang chạy sáng màu; ô điều khiển từng thiết bị theo phòng |
| Biểu đồ | Nhiệt độ và độ ẩm 1 giờ, 6 giờ, 24 giờ, 7 ngày; rê chuột xem số; xem dạng bảng |
| Luật | Tạo luật "Nếu ... thì ...", có sẵn luật mẫu |
| Nhật ký | Mọi sự kiện, lọc theo loại, xem trang cũ hơn |
| Cài đặt | Bật tắt và chỉnh ngưỡng luật cố định, quản lý thẻ từ, nút giả lập rò gas cho demo |

Luôn hiện ở đầu trang: bốn nút chế độ, dải cảnh báo (gas, đột nhập, board mất kết nối), nút giọng nói.

**Giọng nói tiếng Việt** dùng Web Speech API của Chrome: nói "bật đèn trần", "đèn ngủ 30 phần trăm", "đóng rèm",
"chế độ đi ngủ", trang web hiểu câu rồi gửi lệnh. Không tốn tiền, không cần thêm phần cứng.

> **[CẦN ĐIỀN]** Ảnh chụp màn hình từng thẻ trên máy tính và trên điện thoại.

## 9. Kiểm thử

### 9.1. Kiểm thử tự động

| Phần | Cách kiểm thử | Số ca |
|---|---|---|
| Firmware | Unity trên laptop (`pio test -e native`): lõi, protocol, services, contract test của port | **[CẦN ĐIỀN]** số ca khi chạy (khoảng 177 lúc viết) |
| Server | `bun test`: luật, chế độ, chống trộm, luật người dùng, API, contract test chạy cho cả bộ nhớ và PostgreSQL thật | 129 |
| Web | `bun test`: trạng thái nhà, biểu đồ, giọng nói, mô tả luật, sơ đồ nhà, dựng HTML từng thẻ | 64 |

GitHub Actions chạy toàn bộ các bước trên, cộng kiểm tra kiểu TypeScript và biên dịch firmware cho cả hai board, mỗi lần đẩy code.

### 9.2. Chạy thử đầu cuối không cần board

Trước khi có mô hình, nhóm chạy cả hệ thống với Mosquitto và PostgreSQL thật, thay board bằng một script giả
(nhận lệnh, trả lại trạng thái). Đã kiểm tra:

- Lệnh từ web xuống broker không retain, trạng thái giữ lại; lệnh sai trả lỗi tiếng Việt.
- Luật cố định: 31,2°C bật quạt; trời tối đóng rèm; tối và có người bật đèn 80%; mưa thu giàn phơi.
- Quẹt thẻ đúng vào Về nhà, cửa tự đóng sau 10 giây; thẻ lạ hiện thông báo 5 giây.
- Vắng nhà: chuyển động trong 10 giây đầu không báo; sau đó mở cửa sổ thì còi kêu và hiện cảnh báo đột nhập.
- Gas: cảnh báo bật và tắt đúng; nút giả lập bật tắt còi và quạt hút.
- Board mất kết nối và nối lại: cảnh báo bật và tắt.
- Luật người dùng "độ ẩm từ 80%" chạy một lần khi lên 85, không chạy lại khi lên 86.

Qua lần chạy này nhóm tìm và sửa một lỗi: tắt server khi dashboard đang mở thì server treo, vẫn giữ kết nối MQTT,
nên chạy server thứ hai sẽ gửi lệnh hai lần.

### 9.3. Chạy thử trên mô hình

> **[CẦN ĐIỀN]** Bảng kết quả thử trên mô hình thật, mỗi dòng một tình huống: làm gì, mong đợi, thấy gì, đạt hay không.
> Gợi ý các tình huống: từng thiết bị riêng lẻ; độ trễ từ lúc bấm trên điện thoại tới lúc đèn sáng (đo vài lần, lấy trung bình);
> rút WiFi rồi xả gas (còi vẫn kêu); tắt board comfort (board guard vẫn chạy, dashboard hiện dải vàng);
> chạy kịch bản demo 3 lần liên tiếp.

| Tình huống | Mong đợi | Thực tế | Đạt |
|---|---|---|---|
| **[CẦN ĐIỀN]** | | | |

## 10. Kết quả

> **[CẦN ĐIỀN]** Tóm tắt nhóm đã làm được gì so với mục 2, kèm đường dẫn video demo và vài ảnh chụp từ video.

Kịch bản demo 6 phút (chi tiết ở `docs/demo.md`):

| Lúc | Làm | Người xem thấy |
|---|---|---|
| 0:00 | Giới thiệu mô hình và sơ đồ nhà trên dashboard | |
| 0:30 | Bấm đèn trên sơ đồ, kéo thanh trượt | Đèn sáng dần |
| 1:00 | Nói "bật quạt" | Quạt chạy |
| 1:30 | Quẹt thẻ ở cửa | Cửa mở, màn hình chào, đèn bật, rèm mở |
| 2:15 | Che cảm biến ánh sáng; hà hơi vào DHT22 | Đèn bật, rèm đóng; quạt chạy |
| 3:00 | Tạo luật trên web, vẫy tay trước PIR | Đèn màu đổi đỏ |
| 3:45 | Bấm "Vắng nhà", đợi 10 giây, mở cửa sổ | Còi kêu, dải đỏ trên dashboard |
| 4:30 | Tắt WiFi, đưa gas lại gần MQ-2 | Còi và quạt hút vẫn chạy |
| 5:30 | Mở nhật ký và biểu đồ | Toàn bộ buổi demo được ghi lại |

## 11. Hạn chế và hướng phát triển

Hạn chế:

- Hệ thống chạy trong mạng nội bộ, broker và server trên laptop; chưa truy cập được từ xa qua Internet.
- Kết nối MQTT và web chưa mã hóa (chưa dùng TLS, HTTPS); bảo vệ chỉ bằng mật khẩu broker.
- Dashboard chưa có đăng nhập: ai vào được mạng WiFi đều điều khiển được.
- Giọng nói phụ thuộc Chrome và Internet (Chrome gửi tiếng nói lên máy chủ Google để nhận dạng); trên điện thoại mở bằng IP thì trình duyệt không cho dùng micro.
- MQ-2 chỉ cho giá trị thô, không đo được nồng độ gas thật (ppm).
- Lệnh hẹn giờ của luật người dùng mất khi server khởi động lại.
- **[CẦN ĐIỀN]** Hạn chế thấy khi chạy trên mô hình thật.

Hướng phát triển:

- Đưa broker và server lên máy chủ hoặc Raspberry Pi, bật TLS, thêm đăng nhập cho dashboard.
- Gửi thông báo về điện thoại (ví dụ Telegram) khi có gas hoặc đột nhập.
- Nạp firmware qua WiFi (OTA) để không phải cắm cáp.
- Lưu lệnh hẹn giờ vào cơ sở dữ liệu.

## 12. Phân công

> **[CẦN ĐIỀN]** Mỗi người làm phần nào và tỉ lệ đóng góp. Có thể dựa vào lịch sử commit và các issue trên GitHub.

| Thành viên | Công việc | Đóng góp |
|---|---|---|
| **[CẦN ĐIỀN]** | | |

## 13. Tài liệu tham khảo

1. Bun, tài liệu `Bun.serve`, WebSocket, `Bun.SQL`: https://bun.com/docs
2. MQTT.js: https://github.com/mqttjs/MQTT.js
3. Eclipse Mosquitto: https://mosquitto.org/documentation/
4. PostgreSQL 16 Documentation: https://www.postgresql.org/docs/16/
5. React: https://react.dev
6. MDN, Web Speech API: https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API
7. PlatformIO, kiểm thử với Unity: https://docs.piolabs.com/guides/unit-testing
8. Espressif, ESP32 Technical Reference Manual: https://www.espressif.com/en/support/documents/technical-documents
9. Datasheet các module: DHT22, MQ-2, HC-SR501, RC522, SSD1306, WS2812. **[CẦN ĐIỀN]** đường dẫn bản nhóm đã dùng.
