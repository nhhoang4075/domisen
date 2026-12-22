# services

Thiết bị và hub. Dùng port của `core` và payload của `protocol`.

## Hợp đồng của thiết bị (`Device.h`)

- `id` dạng `<phòng>/<thiết-bị>`.
- `begin` đưa đầu ra về trạng thái ban đầu.
- `tick` chạy mỗi vòng loop khi đã nối broker, trả `true` khi cần gửi state. Thiết bị an toàn đặt `runsOffline` thì vẫn được tick khi mất broker; state gửi lại khi nối lại.
- Lệnh không hiểu thì trả `false` kèm lỗi và không đổi gì.
- Mặc định state được retain và gửi lại khi nối lại. Thiết bị báo sự kiện (quẹt thẻ) tắt cả hai để người nghe sau không thấy sự kiện cũ.

## File

| File | Việc |
| --- | --- |
| `Hub` | Nhận thiết bị, đăng ký topic lệnh, gửi state và uptime. Thêm thiết bị chỉ cần `hub.add(...)`. Uptime cộng dồn vào số 64 bit bằng phép trừ 32 bit nên không đặt lại khi `millis()` quay vòng (khoảng 49,7 ngày). |
| `DimmableLight` | Đèn PWM; chỉ khác id và đầu ra. `setOn` dành cho code trên board (nút cảm ứng): bật thì dùng lại mức đã nhớ. |
| `SwitchDevice` | Thiết bị bật tắt. Code trên board bật tắt được bằng `setOn` và khóa ở trạng thái bật; lệnh tắt bị từ chối kèm lý do khóa cho tới khi `unlock`. |
| `SpeedFan` | Quạt PWM có `on` và `level` như đèn, duty tuyến tính và kick-start. Lệnh tới trong lúc kick chỉ đổi mức đích. Luôn khởi động ở trạng thái tắt. |
| `PositionDevice` | Servo có vị trí đặt tên. Vị trí đầu là lúc khởi động; danh sách rỗng thì mọi lệnh đều lỗi. |
| `BinarySensorDevice` | Đầu vào hai trạng thái có chống nhiễu. Lần đọc đầu sau khởi động không gọi callback thay đổi. |
| `TouchToggle` | Đổi trạng thái đèn khi bắt đầu chạm. Giữ tay không lặp, nhả tay không làm gì, lần đọc đầu không tính. |
| `CardReaderDevice` | Quẹt thẻ là sự kiện: gửi một lần, không retain, không gửi lại. Gửi lại khi UID khác, thẻ rời đi rồi quay lại, hoặc đã qua `repeatMs`. |
| `ClimateDevice` | Đo nhiệt độ, độ ẩm theo chu kỳ, đo ngay lần đầu. Đọc lỗi thì báo `null`, không giữ số cũ. |
| `GasSensorDevice` | Làm nóng, lấy mẫu trung bình, báo động có trễ. Gửi state khi alarm đổi và theo chu kỳ. Ngưỡng tắt cao hơn ngưỡng bật thì bị ép xuống bằng, nếu không alarm có thể kẹt. |
| `GasSafety` | Alarm bật: còi và quạt hút bật, quạt bị khóa. Vẫn tắt tiếng còi được và còi im tới lần báo động sau. Alarm tắt: mở khóa, tắt cả hai. |
| `LightSensorDevice` | Lấy mẫu trung bình, chuẩn hóa chiều (`4095 - thô` nếu AO giảm khi sáng), cờ tối có trễ. |
| `RainSensorDevice` | Lấy mẫu trung bình, hai ngưỡng, thay đổi phải giữ ổn định một lúc. Lần đọc đầu là trạng thái hiện tại. |
| `DisplayDevice` | Nhận lệnh chữ; lệnh sai không đổi state hay màn hình. |
