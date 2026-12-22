CREATE TABLE cards (
  uid        text        PRIMARY KEY CHECK (uid ~ '^[0-9A-F]+$'),
  name       text        NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
