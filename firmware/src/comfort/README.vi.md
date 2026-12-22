# comfort (ESP32 B)

Phòng khách, phòng ngủ và ban công. `main.cpp` chỉ lắp ráp adapter, thiết bị và hub. Xem `docs/architecture.md`.

## Chân

| Thiết bị | Chân | Ghi chú |
| --- | --- | --- |
| Đèn trần | GPIO15, LEDC 0 | Đổi từ GPIO25 ngày 17/12/2026. |
| Đèn ngủ | GPIO13, LEDC 1 | Đổi từ GPIO26 ngày 17/12/2026. |
| Quạt phòng khách | GPIO16, LEDC 4 | Module MOSFET LR7843. |
| DHT22 | GPIO14 | |
| Nút cảm ứng TTP223 | GPIO19 | HIGH là đang chạm. Đổi từ GPIO27 vì nhiễu. |
| Cảm biến mưa | GPIO39 (VN, chỉ đọc), ADC1 | Đọc chân AO. |
| Cảm biến ánh sáng (LDR có LM393) | GPIO34, ADC1 | Đọc AO, cấp 3,3V, DO không dùng. |
| Servo giàn phơi SG90 | GPIO32, LEDC 3 | Góc là hằng số, chỉnh khi lắp cơ khí. |

## Chỉnh quạt

Module có opto EL817 nên chậm, không dùng PWM 25 kHz. Quạt rít thì thử tần số khác. Quạt dùng LEDC 4, khác cặp định thời với đèn (0, 1) và servo (2, 3). Duty tối thiểu là mức thấp nhất mà quạt đang quay vẫn giữ được (level 1). Thời gian kick-start là thời gian chạy hết ga khi đi từ đứng yên lên duty thấp.

## Ngưỡng mưa

Đọc AO thay vì DO vì núm trên module chỉ cho hai trạng thái luôn sáng hoặc luôn tối. AO giảm khi tấm ướt. Đo ngày 21/12/2026, không dùng điện trở phụ: khô 4095, nhỏ nước 2100 đến 2400, màng nước còn sót sau mưa khoảng 3300 đến 3800. Ngưỡng nằm giữa, độ trễ rộng, nên màng nước còn sót vẫn tính là đang mưa.

## Cảm biến ánh sáng

Ba hằng số đang là giá trị tạm, chờ đo trên module thật (che tay thì AO tăng hay giảm; số ở phòng sáng, tối, chạng vạng). `light_raw` luôn là số lớn nghĩa là sáng hơn. Xem `docs/mqtt-topics.md`, mục cảm biến ánh sáng.

## Quy tắc tại chỗ

Chạm nút thì đèn trần bật hoặc tắt ngay trên board, kể cả khi mất mạng (`services/TouchToggle`).
