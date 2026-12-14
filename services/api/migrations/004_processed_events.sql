CREATE TABLE processed_events (
  event_id UUID PRIMARY KEY,
  order_id INT NOT NULL REFERENCES orders(id),
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);