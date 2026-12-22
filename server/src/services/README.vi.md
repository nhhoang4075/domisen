# services

[English](README.md)

Hành vi trên các port.

| File | Việc |
| --- | --- |
| `domisen.ts` | Trung tâm server, giống `Hub` của board: nhận MQTT, cập nhật trạng thái nhà, lưu số đo và nhật ký, đẩy xuống web, gửi lệnh. |
| `boardWatch.ts` | Cảnh báo board im lặng hoặc mất kết nối. |
| `fixedRules.ts` | Luật tiện nghi có sẵn (không phải luật an toàn). |
| `modes.ts` | Chế độ một chạm, thẻ cửa và chống trộm. |
| `userRules.ts` | Chạy luật người dùng. |
| `sessions.ts` | Thiết bị đang đăng nhập: tạo, dùng lại, đổi tên, đăng xuất. Giữ trong bộ nhớ, ghi xuống nơi lưu. |
| `pushNotifier.ts` | Gửi cảnh báo nguy hiểm về điện thoại. |

## Luật

- **domisen:** tin retain gửi lại lúc mới nối chỉ để biết trạng thái, không phải thay đổi. Gửi lệnh không chờ board; state mới tới qua MQTT. Lưu lỗi không làm hỏng phần còn lại. `mode/state` do chính server gửi nên không đọc lại.
- **boardWatch:** board gửi uptime mỗi 5 giây, im 30 giây là lỡ khoảng 6 tin. Offline quá lâu thì nâng mức nguy hiểm và ghi nhật ký một lần mỗi đợt.
- **fixedRules:** tối thì bật đèn trần, sáng thì tắt; nóng thì bật quạt; mưa thì thu giàn phơi. Luật chỉ tắt thứ chính nó bật; người dùng tự điều khiển (hoặc đèn bị tắt bằng bất kỳ cách nào) thì buông. Chế độ có thể tạm dừng luật.
- **modes:** chọn lại chế độ đang ở thì làm lại. Tự đóng mở cửa thì hủy hẹn đóng. Chữ "thẻ không hợp lệ" hiện một lúc rồi trả chữ cũ. Giả lập gas để demo khi không được dùng bật lửa thật. Thôi canh thì xóa cảnh báo đột nhập và tắt còi nếu không có gas.
- **userRules:** chạy khi điều kiện từ sai thành đúng, không lặp khi vẫn đúng, và tối đa một lần trong thời gian chờ để hai luật không bật tắt mãi. Điều kiện giờ được xét định kỳ. Luật đã lưu, tin retain và luật mới chỉ ghi nhận điều kiện, lần sau mới chạy. Sửa hay xóa luật thì hủy lệnh hẹn giờ.
- **pushNotifier:** mỗi cảnh báo nguy hiểm gửi một lần khi đang bật; cảnh báo đã bật lúc khởi động coi như đã gửi. Thiết bị hủy đăng ký (`gone`) thì xóa.
- **domisen, lệnh từ ngoài:** broker dội lại cả tin `cmd` của chính mình. Mỗi lệnh đã gửi được nhớ 30 giây; `cmd` không khớp lệnh nào là do nơi khác gửi, ghi nhật ký mức cảnh báo.
- **sessions:** "lần dùng cuối" chỉ ghi xuống tối đa mỗi phút một lần, trừ khi đổi địa chỉ.
