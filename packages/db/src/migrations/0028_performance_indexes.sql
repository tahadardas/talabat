CREATE INDEX IF NOT EXISTS orders_posting_status_order_date_idx
  ON orders (posting_status, order_date);

CREATE INDEX IF NOT EXISTS orders_project_idx
  ON orders (project_id);

CREATE INDEX IF NOT EXISTS orders_delegate_idx
  ON orders (delegate_id);

CREATE INDEX IF NOT EXISTS delivery_tickets_status_ticket_date_idx
  ON delivery_tickets (status, ticket_date);

CREATE INDEX IF NOT EXISTS delivery_tickets_ownership_status_idx
  ON delivery_tickets (vehicle_ownership, status);

CREATE INDEX IF NOT EXISTS cement_stock_movements_order_type_direction_idx
  ON cement_stock_movements (order_id, movement_type, direction);

CREATE INDEX IF NOT EXISTS cement_stock_movements_balance_idx
  ON cement_stock_movements (affects_balance, direction, occurred_at);

CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx
  ON audit_logs (created_at);

CREATE INDEX IF NOT EXISTS users_role_idx
  ON users (role_id);
