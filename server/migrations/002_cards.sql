-- Thẻ từ được phép mở cửa (quẹt là vào chế độ "Về nhà").
CREATE TABLE cards (
  uid        text        PRIMARY KEY CHECK (uid ~ '^[0-9A-F]+$'),
  name       text        NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
