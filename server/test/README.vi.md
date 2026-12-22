# test của server

[English](README.md)

Chạy bằng `bun test`. Service được test với bản giả ở `src/adapters/memory.ts`, `helpers.ts` dựng sẵn. `store.contract.test.ts` chạy cùng bộ test cho store giả và, khi có `TEST_DATABASE_URL`, cho PostgreSQL. Tên test bằng tiếng Anh; chữ người dùng nhìn thấy vẫn là tiếng Việt.
