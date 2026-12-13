ALTER TABLE leased_out_tickets RENAME TO leased_out_tickets_legacy;

CREATE TABLE leased_out_tickets (
  id TEXT PRIMARY KEY NOT NULL,
  ticket_no INTEGER NOT NULL,
  ticket_date TEXT NOT NULL,
  vehicle_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  delivered_quantity_m3 REAL NOT NULL DEFAULT 0.0,
  fuel_consumed_liters REAL NOT NULL DEFAULT 0.0,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (vehicle_id) REFERENCES vehicles (id) ON DELETE RESTRICT,
  FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
);

INSERT INTO leased_out_tickets (
  id,
  ticket_no,
  ticket_date,
  vehicle_id,
  customer_name,
  delivered_quantity_m3,
  fuel_consumed_liters,
  notes,
  created_by,
  created_at,
  updated_at
)
SELECT
  legacy.id,
  legacy.ticket_no,
  legacy.ticket_date,
  legacy.vehicle_id,
  COALESCE(customers.name, 'جهة غير محددة'),
  legacy.delivered_quantity_m3,
  legacy.fuel_consumed_liters,
  legacy.notes,
  legacy.created_by,
  legacy.created_at,
  legacy.updated_at
FROM leased_out_tickets_legacy AS legacy
LEFT JOIN customers ON customers.id = legacy.customer_id;

DROP TABLE leased_out_tickets_legacy;

CREATE UNIQUE INDEX IF NOT EXISTS leased_out_tickets_ticket_no_unique ON leased_out_tickets (ticket_no);
CREATE INDEX IF NOT EXISTS leased_out_tickets_vehicle_date_idx ON leased_out_tickets (vehicle_id, ticket_date);
CREATE INDEX IF NOT EXISTS leased_out_tickets_customer_name_idx ON leased_out_tickets (customer_name);
