PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS roles_name_unique ON roles (name);

CREATE TABLE IF NOT EXISTS permissions (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  description TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS permissions_code_unique ON permissions (code);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id TEXT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (is_active IN (0, 1))
);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique ON users (username);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_logs_entity_idx ON audit_logs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS audit_logs_actor_idx ON audit_logs (actor_user_id);

CREATE TABLE IF NOT EXISTS company_settings (
  id TEXT PRIMARY KEY,
  company_name_ar TEXT NOT NULL,
  company_name_en TEXT NOT NULL,
  logo_path TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  default_paper_size TEXT NOT NULL DEFAULT 'A5',
  default_orientation TEXT NOT NULL DEFAULT 'PORTRAIT',
  default_margin_mm INTEGER NOT NULL DEFAULT 8,
  oil_change_warning_km INTEGER NOT NULL DEFAULT 4500,
  oil_change_due_km INTEGER NOT NULL DEFAULT 5000,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  tax_number TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (status IN ('ACTIVE', 'DISABLED'))
);
CREATE INDEX IF NOT EXISTS customers_name_idx ON customers (name);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  area TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (status IN ('ACTIVE', 'DISABLED'))
);
CREATE INDEX IF NOT EXISTS projects_customer_idx ON projects (customer_id);
CREATE UNIQUE INDEX IF NOT EXISTS projects_customer_name_unique ON projects (customer_id, name);

CREATE TABLE IF NOT EXISTS drivers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  license_no TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (status IN ('ACTIVE', 'DISABLED'))
);

CREATE TABLE IF NOT EXISTS vehicles (
  id TEXT PRIMARY KEY,
  vehicle_no TEXT NOT NULL,
  plate_no TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT '',
  ownership TEXT NOT NULL DEFAULT '',
  default_driver_id TEXT REFERENCES drivers(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (status IN ('ACTIVE', 'DISABLED'))
);
CREATE UNIQUE INDEX IF NOT EXISTS vehicles_vehicle_no_unique ON vehicles (vehicle_no);
CREATE INDEX IF NOT EXISTS vehicles_plate_no_idx ON vehicles (plate_no);

CREATE TABLE IF NOT EXISTS vehicle_oil_changes (
  id TEXT PRIMARY KEY,
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
  changed_at TEXT NOT NULL,
  odometer_km INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS vehicle_oil_changes_vehicle_changed_idx ON vehicle_oil_changes (vehicle_id, changed_at);

CREATE TABLE IF NOT EXISTS concrete_grades (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  cement_kg_per_m3 INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (cement_kg_per_m3 > 0),
  CHECK (status IN ('ACTIVE', 'DISABLED'))
);
CREATE UNIQUE INDEX IF NOT EXISTS concrete_grades_name_unique ON concrete_grades (name);

CREATE TABLE IF NOT EXISTS document_counters (
  id TEXT PRIMARY KEY,
  counter_key TEXT NOT NULL,
  next_value INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (next_value > 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS document_counters_key_unique ON document_counters (counter_key);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_no INTEGER NOT NULL,
  order_date TEXT NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
  concrete_grade_id TEXT NOT NULL REFERENCES concrete_grades(id) ON DELETE RESTRICT,
  requested_quantity_m3 REAL NOT NULL,
  distance_km REAL NOT NULL,
  pump_type TEXT NOT NULL DEFAULT '',
  posting_status TEXT NOT NULL DEFAULT 'DRAFT',
  posted_at TEXT,
  posted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  unposted_at TEXT,
  unposted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  unpost_reason TEXT NOT NULL DEFAULT '',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (requested_quantity_m3 > 0),
  CHECK (distance_km >= 0),
  CHECK (posting_status IN ('DRAFT', 'POSTED', 'UNPOSTED', 'CLOSED', 'CANCELLED'))
);
CREATE UNIQUE INDEX IF NOT EXISTS orders_order_no_unique ON orders (order_no);
CREATE INDEX IF NOT EXISTS orders_order_date_idx ON orders (order_date);
CREATE INDEX IF NOT EXISTS orders_posting_status_idx ON orders (posting_status);
CREATE INDEX IF NOT EXISTS orders_customer_idx ON orders (customer_id);

CREATE TABLE IF NOT EXISTS delivery_tickets (
  id TEXT PRIMARY KEY,
  ticket_no INTEGER NOT NULL,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  ticket_date TEXT NOT NULL,
  departure_time TEXT NOT NULL,
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
  driver_id TEXT NOT NULL REFERENCES drivers(id) ON DELETE RESTRICT,
  delivered_quantity_m3 REAL NOT NULL,
  ticket_distance_snapshot_km REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  print_status TEXT NOT NULL DEFAULT 'NOT_PRINTED',
  print_count INTEGER NOT NULL DEFAULT 0,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (delivered_quantity_m3 > 0),
  CHECK (ticket_distance_snapshot_km >= 0),
  CHECK (status IN ('ACTIVE', 'CANCELLED')),
  CHECK (print_status IN ('NOT_PRINTED', 'PRINTED', 'REPRINTED')),
  CHECK (print_count >= 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS delivery_tickets_ticket_no_unique ON delivery_tickets (ticket_no);
CREATE INDEX IF NOT EXISTS delivery_tickets_order_idx ON delivery_tickets (order_id);
CREATE INDEX IF NOT EXISTS delivery_tickets_vehicle_date_idx ON delivery_tickets (vehicle_id, ticket_date);

CREATE TABLE IF NOT EXISTS cement_purchases (
  id TEXT PRIMARY KEY,
  supplier_name TEXT NOT NULL,
  purchase_date TEXT NOT NULL,
  quantity_kg REAL NOT NULL,
  unit_price REAL NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (quantity_kg > 0),
  CHECK (unit_price >= 0)
);
CREATE INDEX IF NOT EXISTS cement_purchases_date_idx ON cement_purchases (purchase_date);

CREATE TABLE IF NOT EXISTS cement_stock_movements (
  id TEXT PRIMARY KEY,
  occurred_at TEXT NOT NULL,
  direction TEXT NOT NULL,
  movement_type TEXT NOT NULL,
  quantity_kg REAL NOT NULL,
  order_id TEXT REFERENCES orders(id) ON DELETE RESTRICT,
  purchase_id TEXT REFERENCES cement_purchases(id) ON DELETE RESTRICT,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  CHECK (direction IN ('IN', 'OUT')),
  CHECK (movement_type IN ('PURCHASE', 'ORDER_POSTING', 'ORDER_UNPOSTING', 'ADJUSTMENT')),
  CHECK (quantity_kg > 0)
);
CREATE INDEX IF NOT EXISTS cement_stock_movements_occurred_idx ON cement_stock_movements (occurred_at);
CREATE INDEX IF NOT EXISTS cement_stock_movements_order_idx ON cement_stock_movements (order_id);
CREATE INDEX IF NOT EXISTS cement_stock_movements_type_idx ON cement_stock_movements (movement_type);

CREATE TABLE IF NOT EXISTS print_templates (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  document_type TEXT NOT NULL,
  paper_size TEXT NOT NULL,
  orientation TEXT NOT NULL,
  margin_mm INTEGER NOT NULL DEFAULT 8,
  is_default INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (is_default IN (0, 1)),
  CHECK (paper_size IN ('A4', 'A5', 'A6', 'THERMAL_80', 'THERMAL_58', 'CUSTOM')),
  CHECK (orientation IN ('PORTRAIT', 'LANDSCAPE')),
  CHECK (status IN ('ACTIVE', 'DISABLED'))
);
CREATE UNIQUE INDEX IF NOT EXISTS print_templates_code_unique ON print_templates (code);

CREATE TABLE IF NOT EXISTS print_template_versions (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL REFERENCES print_templates(id) ON DELETE CASCADE,
  version_no INTEGER NOT NULL,
  html_content TEXT NOT NULL,
  css_content TEXT NOT NULL,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  CHECK (version_no > 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS print_template_versions_template_version_unique
  ON print_template_versions (template_id, version_no);
