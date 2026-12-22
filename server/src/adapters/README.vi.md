# adapters

[English](README.md)

| File | Việc |
| --- | --- |
| `mqtt.ts` | Broker thật bằng [MQTT.js](https://github.com/mqttjs/MQTT.js#readme). Chỉ đăng ký `domisen/#` khi đã có hàm nhận tin, vì broker gửi state retain đúng một lần lúc đăng ký, tin tới sớm hơn sẽ bị rơi. Nối lại sau 2 giây và đăng ký lại mỗi lần. `close` đến cả khi lần nối đầu thất bại, `offline` khi đang nối mà mất. |
| `postgres.ts` | Nơi lưu dùng [SQL client](https://bun.com/docs/runtime/sql) có sẵn của Bun. |
| `webpush.ts` | [web-push](https://github.com/web-push-libs/web-push) 4.0.0 (mã hóa RFC 8291, VAPID). Subject phải là `mailto:` hoặc `https:`; khóa sai thì ném lỗi. `sendFn` để test thay cách gửi. |
| `memory.ts` | Bản giả của mọi port, giống `adapters_fake`: ghi lại những gì gửi, giả lập tin đến và nối lại, tua đồng hồ giả và chạy việc đến giờ đúng thứ tự. |

## postgres.ts

- `migrate` chạy các file trong `migrations/` chưa chạy, theo thứ tự tên, mỗi file trong một transaction. Migration được nhận theo số đầu tên, nên đổi tên file không làm chạy lại.
- JSON truyền dạng chuỗi rồi ép `::text::jsonb` vì Bun 1.4.3 chưa có `sql.json`; thiếu `::text` thì Bun mã hóa hai lần.
