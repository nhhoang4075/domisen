# components

[English](README.md)

| File | Hiện gì |
| --- | --- |
| `Home`, `HouseMap`, `RoomPanel`, `DeviceCard` | Mặt bằng, phòng đang chọn và điều khiển thiết bị. |
| `ModeDock`, `Voice` | Chế độ và giọng nói. |
| `Happening`, `EventLog`, `Alerts` | Chuyện đang xảy ra, nhật ký, cảnh báo và thông báo ngắn. |
| `ClimateChart` | Biểu đồ. |
| `RulesEditor`, `FixedRules`, `ScheduleForm` | Tự động hóa. |
| `Settings`, `BoardsPanel`, `Cards`, `PushPanel`, `ThemeSwitch`, `DevicesPanel`, `PinForm` | Cài đặt, thiết bị đang đăng nhập và đổi PIN. |
| `ConfirmDialog`, `Login` | Popup xác nhận và màn PIN. |

## Hành vi

- "Thêm luật" có hai tab, theo điều kiện và hẹn giờ, chung một hộp thoại.
- Mặt bằng chuyển động theo trạng thái: quạt quay nhanh hơn ở mức cao, đèn toả theo độ sáng, cửa mở đổi sang icon cửa mở, cảm biến ánh sáng hiện mặt trăng khi tối, giàn phơi trượt, mưa rơi, gas và còi phát sóng, ngọn lửa bập bùng. Mưa nhỏ giọt, nút chạm nhấn xuống, móc áo đung đưa khi đang phơi, đầu đọc thẻ, màn hình và nút chạm lan sóng khi quẹt thẻ, đổi chữ hoặc chạm. Bấm thiết bị hiện vòng xoay tới khi board trả lời, xong thì nảy, lỗi hoặc quá hạn thì lắc. Số đo cảm biến định kỳ không chuyển động, bật giảm chuyển động thì tắt hết. Icon trong danh sách phòng đứng yên, chỉ có vòng xoay quanh icon khi lệnh đang gửi.
- Đường biểu đồ vẽ dần khi mở trang hoặc đổi khoảng thời gian, không vẽ lại khi cập nhật định kỳ. Số liệu trên mỗi biểu đồ hiện mờ dần khi đổi.
- Lệnh được kiểm bằng đúng hàm của server trước khi gửi.
- Thiết bị của board mất kết nối hiện "không có tín hiệu" thay vì giá trị cũ; nhãn phòng nói một lần.
- Thanh trượt chỉ hiện khi thiết bị đang bật và gửi khi thả tay.
- Chữ trên màn hình cửa sửa ở ô riêng mở từ hàng thiết bị.
- Bấm mặt bằng bằng chuột hay ngón tay không nhận tiêu điểm (không có vòng viền); Tab bàn phím vẫn có. Nhãn phòng đo chữ thật vì mỗi phông một độ rộng.
- Popup xác nhận dùng `<dialog>` (khóa tiêu điểm, Esc). Huỷ đứng trước để Enter không mở cửa; bấm nền mờ là Huỷ.
- Menu chọn tự vẽ: Esc chỉ đóng menu (bắt ở pha capture), trong hộp thoại thì phải vẽ bên trong nó vì `showModal` ở lớp trên cùng.
- Ngưỡng trên biểu đồ lặp lại hằng số của firmware (`kGasAlarmOnRaw`, `kGasAlarmOffRaw`, `kRainWetBelowRaw`, `kRainDryAtOrAboveRaw`). Đổi thì đổi cả hai.
- Giọng nói chạy khi trình duyệt chốt câu, hoặc sau một quãng ngừng nếu trình duyệt không bao giờ chốt, để câu nói dở không bật nhầm. Trình duyệt không hỗ trợ thì ẩn.
- Nhật ký chỉ hiện địa chỉ của thao tác người dùng khi bấm vào dòng đó.
- Có gas thì chuyển khung nhìn sang bếp.
