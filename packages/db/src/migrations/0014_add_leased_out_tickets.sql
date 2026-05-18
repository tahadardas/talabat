CREATE TABLE IF NOT EXISTS leased_out_tickets (
  id TEXT PRIMARY KEY NOT NULL,
  ticket_no INTEGER NOT NULL,
  ticket_date TEXT NOT NULL,
  vehicle_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  delivered_quantity_m3 REAL NOT NULL DEFAULT 0.0,
  fuel_consumed_liters REAL NOT NULL DEFAULT 0.0,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (vehicle_id) REFERENCES vehicles (id) ON DELETE RESTRICT,
  FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT,
  FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS leased_out_tickets_ticket_no_unique ON leased_out_tickets (ticket_no);
CREATE INDEX IF NOT EXISTS leased_out_tickets_vehicle_date_idx ON leased_out_tickets (vehicle_id, ticket_date);
CREATE INDEX IF NOT EXISTS leased_out_tickets_customer_idx ON leased_out_tickets (customer_id);

INSERT INTO document_counters (id, counter_key, next_value, created_at, updated_at)
SELECT 'leased_out_counter_id', 'LEASED_OUT_TICKET', 1, datetime('now'), datetime('now')
WHERE NOT EXISTS (SELECT 1 FROM document_counters WHERE counter_key = 'LEASED_OUT_TICKET');
