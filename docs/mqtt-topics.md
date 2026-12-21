# Quy ước MQTT

Mọi topic bắt đầu bằng `domisen/`. Chỉ dùng chữ thường không dấu, kebab-case. Nội dung là JSON.

## Hình dạng topic

| Topic | Hướng | Retain | Ý nghĩa |
|---|---|---|---|
| `domisen/<phòng>/<thiết-bị>/state` | board → server | có | Trạng thái hiện tại |
| `domisen/<phòng>/<thiết-bị>/cmd` | server → board | không | Lệnh điều khiển |
| `domisen/node/<board>/status` | board → server | có | `online` / `offline` (last will) |
| `domisen/mode/set` | web → server | không | Đổi chế độ: `home`, `sleep`, `guest`, `away` |
| `domisen/mode/state` | server → mọi nơi | có | Chế độ hiện tại |

Chế độ (đề xuất trong PR server, chờ chủ dự án duyệt): bốn chế độ của kế hoạch là `home` (Về nhà), `sleep` (Đi ngủ), `guest` (Tiếp khách, kế hoạch có nhưng bảng cũ thiếu), `away` (Vắng nhà).
Nội dung `mode/set` là `{"mode":"away"}`; server cũng nhận chữ trần `away` cho tiện gõ trong MQTTX. `mode/state` luôn là `{"mode":"away"}` (retain).
Server lưu chế độ trong PostgreSQL và gửi lại `mode/state` mỗi lần khởi động. Mỗi chế độ làm gì: `docs/server.md`, mục "Chế độ".

Topic thiết bị theo **phòng và thiết bị**, không theo board. Riêng board ("node") có nhóm `domisen/node/<tên>/...`, server đăng ký `domisen/node/+/status` là thấy cả hai. Dời thiết bị sang board khác thì topic không đổi.

## Ví dụ nội dung

```
domisen/living/ceiling-light/cmd    {"on":true,"level":80}
domisen/living/climate/state        {"temp":29.4,"humidity":71}
domisen/kitchen/gas/state           {"ppm_raw":1830,"alarm":true}
domisen/entrance/door/cmd           {"open":true}
```

## Đèn chỉnh độ sáng (đã làm: #1 đèn trần, #2 đèn ngủ)

Áp dụng cho `living/ceiling-light` (GPIO15) và `bedroom/night-light` (GPIO13). Ví dụ `domisen/living/ceiling-light/cmd` (nhận) và `.../state` (gửi, retain). `level` từ 0 đến 100.

| Lệnh gửi | Kết quả |
|---|---|
| `{"on":true}` | Bật, dùng mức sáng đã nhớ (mặc định 100) |
| `{"on":false}` | Tắt, nhớ mức sáng cũ |
| `{"level":40}` | Đặt mức 40 và bật (nếu không kèm `on`) |
| `{"on":true,"level":80}` | Bật ở mức 80 |
| `{"level":0}` | Tắt, giữ mức cũ |

Board trả lời bằng `.../state`: `{"on":true,"level":80}`. Gửi lại mỗi lần board nối lại broker, nên người mới đăng ký thấy ngay trạng thái hiện tại.

Đấu dây: GPIO15, điện trở 220 ohm, chân dài (anode) của LED, chân ngắn (cathode) về GND. PWM 5 kHz, 10 bit, có bù gamma 2,2.

## Nhiệt độ và độ ẩm (đã làm: #4 DHT22)

Topic `domisen/living/climate/state` (retain), board gửi mỗi 10 giây và mỗi lần nối lại broker. Không có lệnh: gửi vào `.../cmd` sẽ nhận lỗi "chỉ đọc".

| Trường | Ý nghĩa |
|---|---|
| `temp` | Nhiệt độ, độ C, làm tròn 1 chữ số thập phân |
| `humidity` | Độ ẩm tương đối, %, làm tròn 1 chữ số thập phân |

Ví dụ `{"temp":27.5,"humidity":62}`. Cảm biến đọc lỗi (dây lỏng, chưa đo được lần nào) thì gửi `{"temp":null,"humidity":null}`.

Đấu dây: DHT22 loại module 3 chân. Chân S (DATA) vào GPIO14, V vào 3V3, G vào GND. Trên board mở rộng cắm đúng bộ G-V-S của GPIO14.

## Quạt phòng khách chỉnh tốc độ (#3, đổi từ relay sang MOSFET ngày 07/11/2026)

Chủ dự án quyết định: quạt phòng khách (`living/fan`) chỉnh được tốc độ bằng PWM qua module MOSFET, thay cho relay bật tắt. Relay cũ bỏ. Vẫn dùng GPIO16.

Lệnh và state **giống đèn chỉnh độ sáng** (xem mục trên): `on` và `level` từ 0 đến 100.

| Lệnh gửi | Kết quả |
|---|---|
| `{"on":true}` | Bật, dùng tốc độ đã nhớ (mặc định 100) |
| `{"on":false}` | Tắt, nhớ tốc độ cũ |
| `{"level":40}` | Đặt tốc độ 40 và bật (nếu không kèm `on`) |
| `{"level":0}` | Tắt, giữ tốc độ cũ |

State `{"on":true,"level":40}` (retain, gửi lại mỗi lần nối lại broker). Lệnh cũ `{"on":true}` và `{"on":false}` vẫn chạy. Lúc bật board quạt luôn tắt.

Khác đèn ở cách đổi `level` ra duty PWM (luật nằm ở `core/Fan.h`):

- Không bù gamma, và quạt nhỏ không quay khi duty thấp, nên level 1 đến 100 đi tuyến tính từ duty tối thiểu đến 1,0: `duty = kFanMinDuty + (1 - kFanMinDuty) * level / 100`. Tắt là duty 0.
- `kFanMinDuty` (`comfort/main.cpp`) mặc định 0,3, chỉnh khi thử trên quạt thật (QGDC4010HSL). Đã đo: không có kick-start thì từ đứng yên phải duty 0,314 trở lên quạt mới quay (0,307 thì không). Có kick-start 300 ms thì phải từ level 8 (duty 0,31 khi min 0,25) quạt mới chạy tốt. Tăng kick-start lên 500 ms thì hạ được min xuống 0,3, level 1 (duty 0,307) khởi động từ đứng yên và chạy tốt: quạt cần thời gian đạt vòng quay trước khi hạ ga. Thay quạt khác thì đo lại.
- **Kick-start (chạy hết ga lúc khởi động):** quạt đứng yên cần duty cao hơn lúc đã quay (đã thấy khi thử: đang quay thì level 1 vẫn quay, đứng yên rồi đặt level 1 thì không tự quay). Nên khi quạt đi từ đứng yên (duty đang ra là 0) lên một duty thấp hơn 1,0, board cho chạy **hết ga** `kFanKickMs` (mặc định 500 ms, `comfort/main.cpp`) rồi mới hạ về duty đã đặt. Đang quay mà đổi mức thì không kick. Đổi mức trong lúc đang kick chỉ đổi mức đích, không kéo dài thời gian kick. Tắt trong lúc kick thì dừng ngay. Luật `fanNeedsKick` nằm ở `core/Fan.h`; thời gian do dịch vụ `SpeedFan` quản lý (qua `tick` của Hub, nên chỉ chạy khi board đang nối broker).

Phần cứng: module MOSFET **LR7843** (IRLR7843, logic-level nên 3,3 V mở đủ) có opto **EL817** cách ly giữa phía tín hiệu và phía tải. PWM do LEDC kênh 4 (cặp 4 và 5, tách khỏi đèn kênh 0, 1), 10 bit, tần số là hằng số `kFanPwmHz` (mặc định 5000 Hz). EL817 chậm (mỗi cạnh vài micro giây đến hơn chục micro giây) nên **không dùng tần số 25 kHz** thường gặp ở quạt máy tính; nếu quạt rít thì thử các tần số khác trên module thật rồi chốt.

Đấu dây (nhãn đọc ở mặt dưới module; đặt module mặt có chip hướng lên, phía tín hiệu bên trái, chữ `GND` ở trên chữ `PWM`):

- Phía tín hiệu (hai lỗ bên trái, hàn hàng chân đực 2 chân): `PWM` vào GPIO16, `GND` vào GND của ESP32.
- Phía tải (ba lỗ bên phải, hàn cọc vít xanh dương 3 chân). Nhìn từ mặt có chip, từ trên xuống: `-`, `LOAD`, `+`. Nhãn ở mặt dưới đọc ngược lại vì lật bo.
  - `+`: nguồn 5V từ adapter, và dây dương của quạt (hai dây chung một cọc).
  - `LOAD`: dây âm của quạt. Đây là đầu được đóng ngắt.
  - `-`: GND của adapter.
- Phía tín hiệu cách ly với phía tải bằng opto, nên không bắt buộc nối GND của ESP32 với GND của adapter.

Tự bật quạt theo nhiệt độ là luật của **server** (đọc `living/climate/state`, gửi lệnh vào `living/fan/cmd`), không nằm trong board. Hiện chỉ điều khiển tay, ví dụ bằng MQTTX.

## Thiết bị bật tắt (relay, đã làm: #9 quạt hút bếp)

Áp dụng cho `kitchen/exhaust-fan` (relay GPIO32). Chỉ có `on`, không có mức.

| Lệnh gửi | Kết quả |
|---|---|
| `{"on":true}` | Bật |
| `{"on":false}` | Tắt |

Thiếu `on`, hoặc `on` không phải `true`/`false` thì giữ nguyên trạng thái và báo lỗi ở `.../error`. Board trả lời bằng `.../state`: `{"on":true}` (retain, gửi lại mỗi lần nối lại broker). Lúc bật board, thiết bị luôn tắt.

Đấu dây: module relay 1 kênh 5V. IN vào chân điều khiển, VCC vào 5V, GND chung. Quạt 5V đi qua tiếp điểm COM và NO của relay, nguồn quạt từ adapter 5V. Module relay hay chạy mức thấp (IN xuống 0 V thì relay hút), chỉnh bằng hằng số `ActiveLow` trong `main.cpp`. Module đang dùng chạy mức cao (hút khi IN lên 5 V) nên hằng số này là `false`.

## Cảm biến hai trạng thái (đã làm: cảm biến mưa, nút cảm ứng, MC-38)

Cùng một kiểu thiết bị, chỉ khác id, chân, tên trường và mức tín hiệu. Chỉ gửi `state` (retain), không có lệnh: gửi vào `.../cmd` nhận lỗi "chỉ đọc" như DHT22.

| # | Id | Board, chân | Trường | Mức tín hiệu |
|---|---|---|---|---|
| 16 | `balcony/rain` (cảm biến mưa) | comfort, GPIO39 (chân AO) | `raining`, `rain_raw` | Đọc analog, xem mục "Cảm biến mưa đọc chân AO" bên dưới |
| 19 | `living/wall-button` (TTP223) | comfort, GPIO19 | `pressed` | HIGH là đang chạm |
| 12 | `bedroom/window` (công tắc từ MC-38) | guard, GPIO26 | `open` | HIGH là cửa sổ mở |

Ví dụ `domisen/living/wall-button/state`: `{"pressed":true}`.
- Giá trị chỉ đổi khi tín hiệu đã **ổn định** một khoảng thời gian (chống nhiễu): mặc định **50 ms** (nút cảm ứng, công tắc từ). Cảm biến mưa không dùng chống nhiễu này, xem mục "Cảm biến mưa đọc chân AO" bên dưới.
- Gửi ngay khi đổi, và gửi lại khi nối lại broker. Lần đọc đầu tiên sau khi khởi động được nhận ngay (không chờ 50 ms) và gửi đi. Trước lần đọc đầu tiên, state là `{"pressed":null}` (cùng cách với DHT22 khi chưa đo được).
- GPIO35 và 39 chỉ đọc, không có điện trở kéo nội: module phải tự kéo mức (cảm biến mưa nay đọc analog). Chân chưa nối module sẽ nhấp nháy khi có tay lại gần, đó không phải lỗi.
- Mức tín hiệu (HIGH hay LOW là "bật") là hằng số của từng thiết bị trong `main.cpp`; chủ dự án kiểm tra trên module thật.
- **Công tắc từ MC-38** (`bedroom/window`, duyệt 08/11/2026): công tắc lưỡi gà. Nam châm ở gần (cửa sổ đóng) thì tiếp điểm đóng, nối chân với GND, đọc LOW; nam châm xa thì tiếp điểm hở, chân được kéo lên HIGH, tức `{"open":true}`. Dây đứt hoặc rút ra cũng đọc HIGH, tức báo mở (không chắc thì báo mở). Đấu dây: một dây vào GPIO26, một dây vào GND, không phân cực, không cần điện trở ngoài vì firmware bật `INPUT_PULLUP` (`Esp32DigitalIn(26, true)`; GPIO26 có pull-up nội, khác GPIO34 đến 39). Chống nhiễu mặc định 50 ms. Chủ dự án đo trên module thật (08/11/2026): chuyển từ `open:false` sang `open:true` khi nam châm cách khoảng 1,5 đến 2 cm.

## Cảm biến mưa đọc chân AO (đã làm: #16)

`balcony/rain` (comfort, GPIO39, ADC1). Chỉ gửi `state` (retain), không có lệnh. Chủ dự án đổi từ chân DO sang AO ngày 21/12/2026 vì núm chỉnh trên module chỉ có hai trạng thái luôn sáng hoặc luôn tối.

State: `{"rain_raw":4095,"raining":false}`. `rain_raw` là trung bình 8 mẫu ADC (0 đến 4095), giảm khi tấm ướt. Trước lần đọc đầu tiên cả hai trường là `null`.
- Đo ngày 21/12/2026 (module và tấm mới, không điện trở phụ): khô khoảng 4095, nhỏ nước khoảng 2100 đến 2400.
- `raining` bật khi `rain_raw` dưới 3300, tắt khi từ 3800 trở lên, ở giữa giữ nguyên (có trễ). Hai ngưỡng là `kRainWetBelowRaw` và `kRainDryAtOrAboveRaw` trong `comfort/main.cpp`. Màng nước còn sót sau mưa vẫn tính là đang mưa.
- Thay đổi phải giữ ổn định **1 giây** mới đổi `raining`. Lần đọc đầu sau khi khởi động được nhận ngay.
- Lấy mẫu mỗi 250 ms. Gửi ngay khi `raining` đổi, và lặp lại mỗi 10 giây kèm `rain_raw` mới.
- Đấu dây: VCC của module vào **3,3V** (không dùng 5V để AO không vượt 3,3V), GND chung, AO vào GPIO39 (chân VN). Chân DO không dùng.
- Server và web chỉ dùng trường `raining`; `rain_raw` là trường phụ để chỉnh ngưỡng.

## Nút cảm ứng điều khiển đèn trần (đã làm: #24)

Chạm nút TTP223 (`living/wall-button`, GPIO19) thì đèn trần (`living/ceiling-light`) đổi bật tắt ngay trên board `comfort`, kể cả khi mất WiFi hoặc broker. Duyệt thiết kế: chủ dự án, 08/11/2026.
- **Chạm một lần thì đổi qua lại:** đèn tắt thì bật, đèn bật thì tắt. Bật dùng lại mức sáng đã nhớ, tắt giữ mức cũ, đúng như lệnh `{"on":true}` và `{"on":false}` ở mục "Đèn chỉnh độ sáng".
- **Chỉ phản ứng khi bắt đầu chạm:** `pressed` đổi từ `false` sang `true` sau chống nhiễu 50 ms. Giữ tay không lặp lại, nhả tay không làm gì. Chạm ngắn hơn thời gian chống nhiễu thì không tính.
- **Lần đọc đầu sau khi khởi động không tính là chạm:** tay đang đặt trên nút lúc cấp điện thì đèn không tự đổi. Phải nhả tay rồi chạm lần sau.
- **Mất kết nối vẫn chạy:** nút và đèn trần vẫn được tick khi mất broker (`runsOffline`). Nối lại broker thì state hiện tại của đèn được gửi lại một lần như mọi thiết bị.
- **Gửi state:** đèn đổi do chạm thì gửi `domisen/living/ceiling-light/state` (retain) ngay khi đã nối broker. State của nút vẫn là `{"pressed":true|false}` như mục "Cảm biến hai trạng thái".
- **Lệnh MQTT và chạm xen kẽ:** lệnh nào đến sau thì thắng, state luôn đúng với đèn thật.
- Chỉ áp dụng cho đèn trần. Không có chạm giữ để chỉnh độ sáng, và không điều khiển đèn ngủ hay quạt.

## Cảm biến gas MQ-2 (đã làm: #16)

Id `kitchen/gas`, board guard, chân AO vào GPIO35. Topic `domisen/kitchen/gas/state` (retain). Không có lệnh: gửi vào `.../cmd` nhận lỗi "cảm biến chỉ đọc, không nhận lệnh". Duyệt thiết kế: chủ dự án, 08/11/2026.

| Trường | Ý nghĩa |
|---|---|
| `ppm_raw` | Giá trị ADC **thô** 0 đến 4095, trung bình `kGasSamples` = 8 mẫu đọc liên tiếp. Không phải ppm thật (giữ tên trường như bản đầu của tài liệu) |
| `alarm` | `true` khi có gas, tính theo ngưỡng có trễ bên dưới |

Ví dụ `{"ppm_raw":1830,"alarm":true}`.
- **Lấy mẫu** mỗi `kGasSampleMs` = 1000 ms.
- **Ngưỡng có trễ:** `alarm` đổi false sang true khi `ppm_raw >= kGasAlarmOnRaw`, đổi true sang false khi `ppm_raw < kGasAlarmOffRaw`, ở giữa thì giữ nguyên. Phải có `kGasAlarmOffRaw < kGasAlarmOnRaw` để không nhấp nháy quanh ngưỡng. Hai hằng số nằm trong `guard/main.cpp`; chủ dự án đo trên board (không khí sạch, và đưa bật lửa gas chưa châm lửa lại gần) rồi chọn giá trị.
- **Làm nóng:** MQ-2 có điện trở sưởi nên cần thời gian sau khi cấp điện. Trong `kGasWarmupMs` (mặc định 60000, chỉnh theo thực tế khi thử trên board) state là `{"ppm_raw":null,"alarm":false}`, chưa báo động. Hết thời gian làm nóng thì đọc và gửi ngay.
- **Gửi state:** ngay khi `alarm` đổi, và mỗi `kGasPublishMs` = 5000 ms, và mỗi lần nối lại broker.
- **Điện và đấu dây:** MQ-2 cấp 5V từ adapter, chung GND với ESP32. Chân AO ra tới 5V nên qua **cầu phân áp hai điện trở 10 kΩ**: AO, điện trở 10 kΩ, GPIO35, điện trở 10 kΩ, GND. GPIO35 nhận 2,5 V khi AO ra 5 V. GPIO35 thuộc ADC1 nên đọc được khi WiFi bật; chỉ đọc, không có điện trở kéo nội.
- **Phần cứng:** port `AnalogInput` (`read()` trả 0 đến 4095), adapter `Esp32AnalogIn` dùng `analogRead` với độ suy hao 11 dB. Port này dùng lại được cho quang trở (số 5).
- Việc tự bật còi và quạt hút khi `alarm` bật là Phần 2 của #16, mô tả trong mục "Còi và quạt hút".

## Cảm biến ánh sáng (đã làm: #19)

Id `living/light-sensor`, board comfort, chân AO vào GPIO34. Topic `domisen/living/light-sensor/state` (retain). Không có lệnh: gửi vào `.../cmd` nhận lỗi "cảm biến chỉ đọc, không nhận lệnh". Duyệt thiết kế: chủ dự án, 08/11/2026.

| Trường | Ý nghĩa |
|---|---|
| `light_raw` | Giá trị ADC 0 đến 4095, trung bình `samples` = 8 mẫu đọc liên tiếp, đã **chuẩn hóa để lớn hơn là sáng hơn**. Nếu AO của module giảm khi sáng (`kLightAoFallsWhenBright` = `true`) thì `light_raw` = 4095 trừ giá trị đọc thô. Không phải lux |
| `dark` | `true` khi trời tối, tính theo ngưỡng có trễ bên dưới |

Ví dụ `{"light_raw":2310,"dark":false}`.
- **Lấy mẫu** mỗi 1000 ms. Không cần làm nóng.
- **Ngưỡng có trễ:** `dark` đổi false sang true khi `light_raw < kLightDarkBelowRaw`, đổi true sang false khi `light_raw >= kLightBrightAtOrAboveRaw`, ở giữa thì giữ nguyên. Nếu cấu hình `kLightBrightAtOrAboveRaw` nhỏ hơn `kLightDarkBelowRaw` thì firmware nâng nó lên bằng `kLightDarkBelowRaw` (không kẹt). Ba hằng số nằm trong `comfort/main.cpp`; giá trị hiện tại là 800, 1200, `true`, chủ dự án chọn ngày 08/11/2026 sau khi thử trên module thật: phòng sáng bình thường `light_raw` 1800 đến 2000, che con quang trở bằng tay còn 500 đến 800, và AO giảm khi sáng. Chưa đo lúc phòng tối hẳn; nếu cần thì chỉnh lại hai ngưỡng.
- **Gửi state:** ngay khi `dark` đổi, mỗi 10000 ms, và mỗi lần nối lại broker. Lần đọc đầu tiên được nhận ngay và gửi đi. Trước lần đọc đầu tiên, state là `{"light_raw":null,"dark":false}`.
- **Điện và đấu dây:** module quang trở có chip LM393 (4 chân: AO, DO, GND, VCC). Cấp **3,3 V**, chung GND với ESP32; AO nối thẳng GPIO34, không cần cầu phân áp vì AO không vượt điện áp cấp. Chân DO (so sánh bằng núm trên module) **không dùng**. GPIO34 thuộc ADC1 nên đọc được khi WiFi bật; chỉ đọc, không có điện trở kéo nội. Trước khi nối, đo AO bằng đồng hồ để chắc nó không vượt 3,3 V.
- **Phần cứng:** dùng lại port `AnalogInput` và adapter `Esp32AnalogIn` của MQ-2. Luật trễ dùng chung `core/Hysteresis.h` với báo động gas.

## Còi và quạt hút (đã làm: #10 còi, #9 quạt hút bếp)

Dùng lại thiết bị bật tắt của quạt phòng khách: lệnh `{"on":true}` hoặc `{"on":false}`, state `{"on":true}` (retain), khởi động ở trạng thái tắt.

| # | Id | Board, chân | Phần cứng |
|---|---|---|---|
| 10 | `house/alarm` | guard, GPIO27 | Module buzzer **thụ động** 5V, chân VCC vào 5V. Chân I/O kéo lên VCC, kích ở mức thấp |
| 9 | `kitchen/exhaust-fan` | guard, GPIO32 | Relay như quạt phòng khách |

Relay quạt hút có thể chạy mức cao hoặc mức thấp: là hằng số `kExhaustFanActiveLow` trong `guard/main.cpp` (mặc định `false`: hút khi chân lên mức cao), chủ dự án chỉnh khi thử trên board.
Còi là module **thụ động**: cấp mức cao hoặc thấp liên tục chỉ nghe tiếng tách lúc chuyển mức, nên khi bật phải đưa **xung 50 %** ra chân (3000 Hz, hằng số `kAlarmToneHz`, đã thử quét 1000 đến 5000 Hz trên module thật và chọn 3000 Hz), khi tắt **thả chân về đầu vào** (trở kháng cao). Module có điện trở kéo I/O lên 5 V và kích ở mức thấp: giữ mức thấp thì có dòng chạy liên tục qua còi, còn xuất mức cao từ ESP32 chỉ có 3,3 V nên transistor vẫn hé bật và còi nóng (đã thấy khi thử trên board). Thả chân thì điện trở kéo lên đưa I/O lên đủ 5 V, transistor tắt hẳn. Làm bằng adapter `Esp32ToneOutput` cài đặt `DigitalOutput`, nên thiết bị vẫn là `SwitchDevice` với lệnh `{"on":true}` như cũ. Kênh LEDC của còi phải khác cặp với servo (mỗi cặp kênh dùng chung một bộ định thời, tức chung tần số).
**Tự bật khi có gas (an toàn, chạy ngay trên board, không chờ server; #16 phần 2).** Quy tắc nằm trong `GasSafety`, dựa vào `alarm` của `kitchen/gas`:
- `alarm` đổi sang `true`: còi `house/alarm` và quạt hút `kitchen/exhaust-fan` **tự bật**; state của hai thiết bị báo `{"on":true}` như khi bật bằng lệnh.
- Trong lúc `alarm` là `true`: lệnh **tắt quạt hút** từ server bị từ chối với lỗi `{"error":"đang có gas, không tắt quạt hút được"}` (lệnh bật vẫn nhận). Lệnh **tắt còi** được nhận (tắt tiếng), và còi **không tự bật lại** cho đến khi `alarm` xuống `false` rồi lên `true` lần nữa.
- `alarm` đổi sang `false`: bỏ khóa và **tự tắt cả hai**, kể cả khi trước đó đang bật bằng lệnh.
- **Chạy được khi mất kết nối broker:** cảm biến gas vẫn lấy mẫu, còi và quạt hút vẫn tự bật. State chưa gửi được lúc mất mạng sẽ gửi khi nối lại. Thiết bị khác vẫn chỉ chạy khi có kết nối (chỉ thiết bị khai báo `runsOffline()` mới được tick lúc mất kết nối).
- Hệ quả của thời gian làm nóng: sau khi khởi động lại board, `alarm` bị giữ `false` trong `kGasWarmupMs` (60 giây), nên chưa tự bật gì trong thời gian đó.

## Servo cửa (đã làm)

Servo SG90 góc 0 đến 180 độ. Cửa có **hai vị trí có tên**, mỗi vị trí ứng với một góc.

| # | Id | Board, chân | Vị trí (tên: góc ban đầu) |
|---|---|---|---|
| 7 | `entrance/door` | guard, GPIO4 | `closed`: 0, `open`: 90 |

Lệnh `{"position":"open"}`, state `{"position":"open"}` (retain). Tên vị trí không có trong bảng thì báo lỗi và giữ nguyên. Khởi động ở vị trí **đầu tiên** của hàng (`closed`).
Góc là hằng số trong `main.cpp`, chủ dự án chỉnh khi lắp cơ khí. Servo cần 5V từ adapter, không lấy từ ESP32 (xem `docs/gpio.md`).
Điều khiển bằng PWM 50 Hz, xung 0,5 ms (0 độ) đến 2,4 ms (180 độ), bằng cổng `PwmOutput` và `Esp32Pwm(pin, kênh, 50, 16)` đã có, **không thêm thư viện servo**. Servo cửa dùng kênh LEDC 2.

Rèm (`living/curtain`, #14) từng có trong thiết kế nhưng đã **bỏ khi lắp mạch**, nên không còn topic, thiết bị hay luật tự động nào cho nó.

## Servo giàn phơi (đã làm: #17, khôi phục 21/12/2026)

`balcony/clothesline`, comfort, GPIO32, kênh LEDC 3. Giàn phơi có **hai vị trí có tên**: `in` (thu vào, 90 độ) và `out` (đưa ra, 0 độ). Chủ dự án đảo chiều so với bản đầu (17/12/2026) cho khớp với cách lắp cơ khí. Góc là hằng số `kClotheslineInDeg`, `kClotheslineOutDeg` trong `comfort/main.cpp`, chỉnh khi lắp.

Lệnh `{"position":"in"}`, state `{"position":"in"}` (retain). Tên vị trí không có trong bảng thì báo lỗi và giữ nguyên. Khởi động ở vị trí **đầu tiên** của hàng (`in`). Servo cần 5V từ adapter (xem `docs/gpio.md`). Luật `autoClothesline` trên server: trời mưa thì gửi `{"position":"in"}` (xem `docs/server.md`).

## Màn hình OLED (đã làm: #8)

`entrance/display`, guard, I2C: GPIO21 SDA, GPIO22 SCL, SSD1306 128x64, địa chỉ 0x3C. Lệnh `{"text":"Xin chào"}`, state `{"text":"Xin chào"}` (retain).
- Tối đa 4 dòng, các dòng ngăn bằng `\n`, mỗi dòng tối đa **16 ký tự** (đếm ký tự, không đếm byte). Phông `u8g2_font_unifont_t_vietnamese2` cao 16 px, rộng 8 px, nên 4 dòng đầy màn hình và mỗi dòng đủ 128 px.
- Chỉ nhận **ASCII in được** (khoảng trắng đến `~`) và **chữ cái tiếng Việt có dấu dạng dựng sẵn (UTF-8 NFC)**: `a ă â e ê i o ô ơ u ư y` và `đ`, chữ thường và chữ hoa, cùng đủ năm dấu thanh (146 chữ cái, tính cả chữ không dấu). Chữ tổ hợp rời (chữ gốc cộng dấu riêng), ký tự điều khiển, ký tự ngoài tập này và UTF-8 sai đều bị từ chối.
- Chữ được **căn giữa**: mỗi dòng căn giữa theo chiều ngang, cả khối chữ căn giữa theo chiều dọc (một dòng nằm giữa màn hình, bốn dòng đầy màn hình). Việc căn chỉ nằm trong adapter, `text` và state giữ nguyên, không có khoảng trắng đệm.
- Quá 4 dòng, dòng quá 16 ký tự hoặc ký tự không được nhận: báo lỗi, giữ nguyên màn hình.
- Khởi động: màn hình trống, state `{"text":""}`.
- Thư viện `U8g2`, chỉ nằm trong `adapters_esp32`. Không thấy OLED ở địa chỉ I2C thì adapter in lỗi ra Serial và bỏ qua mọi lệnh hiển thị, các thiết bị khác vẫn chạy.

Quyết định 08/11/2026 (chủ dự án duyệt): bản đầu chỉ nhận ASCII, dùng `Adafruit SSD1306` và `Adafruit GFX` (phông 5x7 không có chữ có dấu), mỗi dòng 21 ký tự. Đổi sang `U8g2` với phông Unifont tiếng Việt để hiện được chữ có dấu. Đổi lại mỗi dòng còn 16 ký tự. Đã kiểm tra bằng chương trình thử trên máy: `u8g2_font_unifont_t_vietnamese2` có đủ 146 chữ cái trên, còn `u8g2_font_unifont_t_vietnamese1` thiếu chữ Ư nên không dùng.

## Đầu đọc thẻ RC522 (đã làm: #11)

`entrance/card-reader`, guard, SPI: GPIO16 SDA (SS), GPIO17 SCK, GPIO5 MOSI, GPIO18 MISO, GPIO19 RST (SPI chạy qua GPIO matrix, xem `docs/gpio.md`). **Nguồn 3,3V, không cắm 5V.** Thư viện `MFRC522`.
Khi quẹt thẻ: gửi `domisen/entrance/card-reader/state` là `{"uid":"A3F2197C"}` (UID hex **chữ hoa**, không dấu cách), **không retain**.
- Đây là **sự kiện**, không phải trạng thái: không gửi lại khi nối lại broker (nếu không cửa sẽ tự mở lại khi mất rồi có mạng).
- Cùng một thẻ giữ trên đầu đọc không gửi lặp: chỉ gửi lại sau khi thẻ rời đi, hoặc sau 2 giây.
- Không có lệnh: gửi vào `.../cmd` nhận lỗi "chỉ đọc".
- Lúc khởi động, board đọc thanh ghi phiên bản của RC522 và in ra Serial: `0x91` hoặc `0x92` là chip phản hồi (dây SPI và nguồn đúng), giá trị khác (thường `0x00` hoặc `0xFF`) là sai dây hoặc mất nguồn 3,3V, kèm chân đang dùng. Chỉ in, không đổi hành vi, các thiết bị khác vẫn chạy.
- `Device` cần thêm hai hàm có mặc định cũ, để cảm biến sự kiện báo cho Hub biết: `retainState()` (mặc định `true`) và `publishOnConnect()` (mặc định `true`). Thiết bị này trả `false` cho cả hai.

## Danh sách thiết bị (đề xuất, sửa nếu sai tên phòng)

| # | Topic gốc | Board |
|---|---|---|
| 1 | `living/ceiling-light` | comfort |
| 2 | `bedroom/night-light` | comfort |
| 3 | `living/fan` | comfort |
| 4 | `living/climate` (DHT22) | comfort |
| 5 | `living/light-sensor` | comfort |
| 7 | `entrance/door` | guard |
| 8 | `entrance/display` | guard |
| 9 | `kitchen/exhaust-fan` | guard |
| 10 | `house/alarm` (buzzer) | guard |
| 11 | `entrance/card-reader` | guard |
| 12 | `bedroom/window` | guard |
| 13 | `kitchen/gas` | guard |
| 16 | `balcony/rain` | comfort |
| 17 | `balcony/clothesline` | comfort |
| 19 | `living/wall-button` | comfort |

Các số 14 (rèm) và 15 (vòng LED WS2812) đã bỏ khi lắp mạch (số 17 giàn phơi được khôi phục ngày 21/12/2026); không đánh số lại để số của các thiết bị còn lại giữ nguyên trong kế hoạch và bản vẽ mặt bằng.

## Topic của board (node)

| Topic | Hướng | Retain | Nội dung |
|---|---|---|---|
| `domisen/node/<board>/status` | board → server | có | `online` (Hub gửi khi nối), `offline` (broker gửi khi board mất kết nối) |
| `domisen/node/<board>/uptime` | board → server | không | Số giây từ lúc bật, 5 giây một lần |
| `domisen/node/<board>/ping` | → board | không | Nội dung bất kỳ |
| `domisen/node/<board>/pong` | board → | không | Board trả lại đúng nội dung của ping |

## Lỗi lệnh

Thiết bị không hiểu lệnh thì **giữ nguyên trạng thái** và gửi `domisen/<phòng>/<thiết-bị>/error` (không retain):
`{"error":"level phải là số nguyên từ 0 đến 100"}`. Xem được ngay trong MQTTX, không cần mở Serial.
