# components

[English](README.md)

| File | Hiện gì |
| --- | --- |
| `Home`, `HouseMap`, `RoomPanel`, `DeviceCard` | Mặt bằng, phòng đang chọn và điều khiển thiết bị. |
| `ModeDock`, `Voice` | Chế độ và giọng nói. |
| `Happening`, `EventLog`, `Alerts` | Chuyện đang xảy ra, nhật ký, cảnh báo và thông báo ngắn. |
| `ClimateChart` | Biểu đồ. |
| `RulesEditor`, `FixedRules`, `ScheduleForm` | Tự động hóa. |
| `Settings`, `BoardsPanel`, `Cards`, `PushPanel`, `ThemeSwitch` | Cài đặt. |
| `ConfirmDialog`, `Login` | Popup xác nhận và màn PIN. |

## Hành vi

- "Thêm luật" có hai tab, theo điều kiện và hẹn giờ, chung một hộp thoại.
- Lệnh được kiểm bằng đúng hàm của server trước khi gửi.
- Thiết bị của board mất kết nối hiện "không có tín hiệu" thay vì giá trị cũ; nhãn phòng nói một lần.
- Thanh trượt chỉ hiện khi thiết bị đang bật và gửi khi thả tay.
- Chữ trên màn hình cửa sửa ở ô riêng mở từ hàng thiết bị.
- Bấm mặt bằng bằng chuột hay ngón tay không nhận tiêu điểm (không có vòng viền); Tab bàn phím vẫn có. Nhãn phòng đo chữ thật vì mỗi phông một độ rộng.
- Popup xác nhận dùng `<dialog>` (khóa tiêu điểm, Esc). Huỷ đứng trước để Enter không mở cửa; bấm nền mờ là Huỷ.
- Menu chọn tự vẽ: Esc chỉ đóng menu (bắt ở pha capture), trong hộp thoại thì phải vẽ bên trong nó vì `showModal` ở lớp trên cùng.
- Ngưỡng trên biểu đồ lặp lại hằng số của firmware (`kGasAlarmOnRaw`, `kGasAlarmOffRaw`, `kRainWetBelowRaw`, `kRainDryAtOrAboveRaw`). Đổi thì đổi cả hai.
- Giọng nói chỉ chạy khi đã chốt câu để câu nói dở không bật nhầm. Trình duyệt không hỗ trợ thì ẩn.
- Có gas thì chuyển khung nhìn sang bếp.
