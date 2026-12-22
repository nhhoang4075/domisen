# protocol

Nơi duy nhất ghép tên topic và mã hóa, giải mã payload. Quy ước ở `docs/mqtt-topics.md`.

`Topics.h`: id thiết bị dạng `<phòng>/<thiết-bị>` (ví dụ `living/ceiling-light`); board là `guard` và `comfort`.

## Payload

| File | Payload |
| --- | --- |
| `Switch` | `{"on":true}` hoặc `{"on":false}`; khác đi là lỗi. |
| `Light` | Lệnh và trạng thái đèn chỉnh độ sáng; đầu vào sai thì trả `false` kèm lỗi. |
| `Position` | `{"position":"open"}`. Thiếu trường, sai kiểu hay tên lạ đều báo một lỗi nêu đủ tên hợp lệ. |
| `Display` | Lệnh và trạng thái chữ. |
| `CardReader` | `{"uid":"A3F2197C"}`, chưa đọc thẻ nào là `{"uid":null}`. |
| `Climate` | `{"temp":27.5,"humidity":62}` (một chữ số thập phân), hoặc cả hai `null`. |
| `Gas` | `{"ppm_raw":1830,"alarm":true}`; đang làm nóng thì `ppm_raw` là `null`. |
| `LightSensor` | `{"light_raw":2310,"dark":false}`; chưa đọc thì `light_raw` là `null`. |
| `RainSensor` | `{"rain_raw":3920,"raining":false}`; chưa đọc thì cả hai `null`. |
| `BinarySensor` | Trạng thái cảm biến hai trạng thái. |
| `Error` | `{"error":"..."}`, gửi lên `.../error` khi không hiểu lệnh. |
