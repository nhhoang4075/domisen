-- Thiết bị đã bật thông báo đẩy (Web Push): mỗi điện thoại hoặc trình duyệt một dòng.
CREATE TABLE push_subscriptions (
  endpoint   text        PRIMARY KEY,
  p256dh     text        NOT NULL,
  auth       text        NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
