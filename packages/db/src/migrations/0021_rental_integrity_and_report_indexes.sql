ALTER TABLE delivery_tickets
  ADD COLUMN rental_owner_name_snapshot TEXT NOT NULL DEFAULT '';

UPDATE delivery_tickets
SET rental_owner_name_snapshot = COALESCE(
  (SELECT vehicles.rental_owner_name FROM vehicles WHERE vehicles.id = delivery_tickets.vehicle_id),
  ''
)
WHERE vehicle_ownership = 'rented' AND rental_owner_name_snapshot = '';

CREATE INDEX IF NOT EXISTS delivery_tickets_date_status_idx
  ON delivery_tickets (ticket_date, status);

CREATE INDEX IF NOT EXISTS orders_pump_ownership_date_idx
  ON orders (pump_ownership, order_date);

CREATE INDEX IF NOT EXISTS leased_out_tickets_ticket_date_idx
  ON leased_out_tickets (ticket_date);

CREATE TRIGGER IF NOT EXISTS leased_out_tickets_validate_insert
BEFORE INSERT ON leased_out_tickets
WHEN NEW.delivered_quantity_m3 < 0 OR NEW.fuel_consumed_liters < 0 OR trim(NEW.customer_name) = ''
BEGIN
  SELECT RAISE(ABORT, 'Invalid leased-out ticket values');
END;

CREATE TRIGGER IF NOT EXISTS leased_out_tickets_validate_update
BEFORE UPDATE ON leased_out_tickets
WHEN NEW.delivered_quantity_m3 < 0 OR NEW.fuel_consumed_liters < 0 OR trim(NEW.customer_name) = ''
BEGIN
  SELECT RAISE(ABORT, 'Invalid leased-out ticket values');
END;
