# core

[English](README.md)

Luật thuần và kiểu dữ liệu: không socket, không database. `web` import `types.ts` chỉ để lấy kiểu.

| File | Việc |
| --- | --- |
| `ports.ts` | Interface ra bên ngoài: broker, nơi lưu, gửi push, đồng hồ, log. |
| `types.ts` | Kiểu dùng chung với web. |
| `topics.ts` | Nơi duy nhất ghép topic `domisen/...`, giống `protocol/Topics.h` của firmware. |
| `devices.ts` | Danh sách thiết bị theo `docs/mqtt-topics.md`; dùng kiểm tra lệnh và vẽ web. |
| `commands.ts` | Kiểm tra lệnh trước khi gửi. Board vẫn kiểm lại và quyết định cuối; trường lạ bị bỏ. |
| `describe.ts` | Câu tiếng Việt ngắn cho nhật ký. |
| `house.ts` | State mới nhất của mọi thiết bị và board, trong bộ nhớ. |
| `alerts.ts` | Cảnh báo đang hiệu lực; bật lại giữ nguyên lúc bắt đầu. Nặng nhất trước, cùng mức cũ trước. |
| `access.ts` | PIN dùng chung, bản băm đã lưu và token. |
| `sessions.ts` | Kiểu của máy đăng nhập và tên máy đọc từ trình duyệt. |
| `modes.ts` | Bốn chế độ và lệnh của từng chế độ (`docs/server.md`). |
| `ruleSettings.ts` | Bật tắt và ngưỡng của luật có sẵn. |
| `userRules.ts` | Luật người dùng tạo: "nếu mọi điều kiện đúng thì làm các việc". |
| `history.ts` | Số đo nào vẽ biểu đồ. Chỉ cặp có trong danh sách để `/api/history` không đọc trường tùy ý. |
| `push.ts` | Kiểm tra đăng ký push và soạn nội dung thông báo. |

## Luật

- **Lệnh:** board chỉ nhận chữ Việt dựng sẵn (NFC), máy Mac hay gõ dạng tổ hợp nên chuẩn hóa ở đây.
- **House:** board mất kết nối thì xóa uptime. "offline" do broker gửi (last will) nên không tính là board gửi tin. Uptime chỉ gửi khi đang nối, nên có uptime là online, kể cả khi server bật sau.
- **Access:** token là `<hạn>.<phiên>.<HMAC-SHA256>` với khóa suy từ PIN, nên sống qua khởi động lại và mất hiệu lực khi đổi PIN. PIN đổi trên app được lưu dạng băm scrypt kèm dấu của `ACCESS_PIN`; khi chính `ACCESS_PIN` đổi thì PIN đã lưu bị bỏ qua, đó là đường vào lại khi quên. Token 30 ngày; sai nhiều lần (đếm theo IP) thì khóa một lúc, và 30 lần sai từ mọi địa chỉ trong 10 phút thì khóa mọi lượt đăng nhập, phòng khi địa chỉ bị giả. Không đặt PIN thì không khóa.
- **Chế độ:** `domisen/mode/set` nhận `{"mode":"away"}` hoặc chữ trần `away` (tiện trong MQTTX). Thiết bị không liệt kê thì giữ nguyên. Cửa mở do "Về nhà" tự đóng; "Vắng nhà" chờ rồi mới canh để người kịp ra.
- **Cài đặt luật:** ghép phần sửa rồi kiểm tra; khóa lạ hay giá trị sai thì không đổi gì. Bản lưu cũ được ghép lên mặc định.
- **Luật người dùng:** khung giờ `[from, to)` với `to < from` là qua nửa đêm, theo giờ máy chạy server. Chưa có số đo hoặc cảm biến lỗi thì điều kiện sai. Quẹt thẻ là sự kiện, không phải trạng thái.
- **Push:** chỉ nhận `endpoint` của dịch vụ push thật, nếu không ai có token cũng bắt server gọi địa chỉ bất kỳ. Cùng `tag` thì thay thông báo cũ mà không bật lên (trên macOS), nên mỗi lần báo động và mỗi lần gửi thử có một `tag` riêng.
