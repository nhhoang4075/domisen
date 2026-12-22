CREATE TABLE rules (
  id         serial      PRIMARY KEY,
  name       text        NOT NULL,
  enabled    boolean     NOT NULL DEFAULT true,
  conditions jsonb       NOT NULL,
  actions    jsonb       NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
