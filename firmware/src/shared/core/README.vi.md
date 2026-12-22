# core

Luật thuần và các port chúng cần. Không Arduino, mạng, JSON hay số chân, và không tự đọc đồng hồ: thời gian được truyền vào.

## File

| File | Việc |
| --- | --- |
| `Ports.h` | Interface cho những thứ luật cần từ bên ngoài; chỉ adapter biết phần cứng. |
| `Light.h` | Trạng thái đèn chỉnh độ sáng. |
| `Fan.h` | Luật quạt chỉnh tốc độ. |
| `Gas.h` | Báo động gas có trễ. |
| `Hysteresis.h` | Cờ hai ngưỡng tổng quát. |
| `LightSensor.h` | Chuẩn hóa chiều cảm biến và cờ "trời tối". |
| `LinkRecovery.h` | Khi nào nối lại đường truyền vì mất broker quá lâu. |
| `Servo.h` | Góc servo ra duty PWM. |
| `DisplayText.h` | Chữ nào OLED hiện được. |

## Hợp đồng của port

| Port | Hợp đồng |
| --- | --- |
| `PwmOutput` | Duty 0.0 đến 1.0; adapter tự giới hạn và đổi sang độ phân giải phần cứng. |
| Cảm biến khí hậu | Đọc lỗi thì trả `nullopt`, không trả NaN. Nhiệt độ °C, độ ẩm %. |
| Đầu ra số | `on` là nghĩa logic; relay chạy mức thấp là việc của adapter. |
| Đầu vào số | `true` khi chân ở mức HIGH. |
| Đầu vào analog | Giá trị thô 12 bit, 0 đến 4095, mỗi lần gọi một mẫu. |
| Đầu đọc thẻ | `poll()` trả UID thẻ mới đưa vào, hex chữ hoa không dấu cách, hoặc rỗng. Bỏ qua thẻ còn giữ trên đầu đọc là việc của thiết bị. |
| Màn hình chữ | Mỗi phần tử danh sách là một dòng. |
| Transport | Tự nối lại và đăng ký lại topic. `publish` trả `false` khi chưa nối. Đăng ký trước khi nối vẫn được giữ. Handler kết nối chạy sau mỗi lần nối. |

## Luật

- **Gas:** bật khi `raw >= onRaw`, chỉ tắt khi dưới `offRaw`; ở giữa giữ nguyên để không nhấp nháy. Cần `offRaw < onRaw`.
- **Hysteresis:** kiểu cao bật khi `>= onAtOrAbove`, tắt khi dưới `offBelow`; kiểu thấp bật khi dưới `onBelow`, tắt khi `>= offAtOrAbove`.
- **Đèn:** mức 1 đến 100 được nhớ khi tắt. Trong lệnh, `level > 0` đặt mức và bật trừ khi `on` nói khác, `level = 0` tắt và giữ mức cũ, `on` quyết định cuối cùng. Bù gamma để 0 đến 100 nhìn thấy đều.
- **Quạt:** dùng chung trạng thái với đèn. Quạt nhỏ không quay khi duty thấp, nên mức 1 đến 100 đi tuyến tính từ `minDuty` đến 1.0 (không bù gamma). Tắt là duty 0. Quạt đứng yên cần duty cao hơn quạt đang quay, nên từ 0 lên duty dưới 1.0 thì chạy hết ga trước (kick-start).
- **Cảm biến ánh sáng:** chuẩn hóa để số lớn là sáng hơn. Cờ tối bật khi dưới `darkBelow`, tắt khi `>= brightAtOrAbove`.
- **Nối lại đường truyền:** nối lại khi đã mất từ `afterMs` và đã qua `afterMs` kể từ lần thử trước. Phép trừ không dấu nên đúng cả khi `millis()` quay vòng.
- **Servo:** chu kỳ 20 ms (50 Hz), góc ngoài 0 đến 180 bị cắt, xung dài nhất khoảng 2,4 ms.
- **Chữ hiển thị:** ASCII và chữ Việt dựng sẵn (NFC), khớp phông `u8g2_font_unifont_t_vietnamese2`. Bảng được xếp tăng dần để tìm nhị phân. Từ chối UTF-8 hỏng hoặc 4 byte.
