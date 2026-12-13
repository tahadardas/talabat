CREATE TABLE vehicle_maintenance_records (
  id TEXT PRIMARY KEY,
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
  maintenance_type TEXT NOT NULL CHECK (maintenance_type IN ('PREVENTIVE', 'REPAIR', 'INSPECTION', 'TIRES', 'BATTERY', 'ACCIDENT', 'OTHER')),
  title TEXT NOT NULL CHECK (trim(title) <> ''),
  performed_at TEXT NOT NULL,
  odometer_km INTEGER NOT NULL DEFAULT 0 CHECK (odometer_km >= 0),
  workshop TEXT NOT NULL DEFAULT '',
  invoice_no TEXT NOT NULL DEFAULT '',
  cost REAL NOT NULL DEFAULT 0 CHECK (cost >= 0),
  description TEXT NOT NULL DEFAULT '',
  next_due_date TEXT,
  next_due_odometer_km INTEGER CHECK (next_due_odometer_km IS NULL OR next_due_odometer_km >= odometer_km),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (next_due_date IS NULL OR next_due_date >= performed_at)
);

CREATE INDEX vehicle_maintenance_records_vehicle_date_idx
  ON vehicle_maintenance_records (vehicle_id, performed_at);
CREATE INDEX vehicle_maintenance_records_next_due_date_idx
  ON vehicle_maintenance_records (next_due_date);

CREATE TABLE vehicle_asset_parts (
  id TEXT PRIMARY KEY,
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
  maintenance_record_id TEXT REFERENCES vehicle_maintenance_records(id) ON DELETE SET NULL,
  part_name TEXT NOT NULL CHECK (trim(part_name) <> ''),
  category TEXT NOT NULL DEFAULT '',
  part_number TEXT NOT NULL DEFAULT '',
  serial_number TEXT NOT NULL DEFAULT '',
  manufacturer TEXT NOT NULL DEFAULT '',
  installed_at TEXT NOT NULL,
  installed_odometer_km INTEGER NOT NULL DEFAULT 0 CHECK (installed_odometer_km >= 0),
  cost REAL NOT NULL DEFAULT 0 CHECK (cost >= 0),
  supplier TEXT NOT NULL DEFAULT '',
  warranty_until TEXT,
  status TEXT NOT NULL DEFAULT 'INSTALLED' CHECK (status IN ('INSTALLED', 'REMOVED')),
  removed_at TEXT,
  removed_odometer_km INTEGER CHECK (removed_odometer_km IS NULL OR removed_odometer_km >= installed_odometer_km),
  removal_reason TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (warranty_until IS NULL OR warranty_until >= installed_at),
  CHECK (
    (status = 'INSTALLED' AND removed_at IS NULL AND removed_odometer_km IS NULL)
    OR
    (status = 'REMOVED' AND removed_at IS NOT NULL AND removed_at >= installed_at AND trim(removal_reason) <> '')
  )
);

CREATE INDEX vehicle_asset_parts_vehicle_status_idx
  ON vehicle_asset_parts (vehicle_id, status);
CREATE INDEX vehicle_asset_parts_serial_idx
  ON vehicle_asset_parts (serial_number);
CREATE UNIQUE INDEX vehicle_asset_parts_active_serial_unique
  ON vehicle_asset_parts (serial_number)
  WHERE status = 'INSTALLED' AND serial_number <> '';

CREATE TABLE vehicle_daily_fuel_entries (
  id TEXT PRIMARY KEY,
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
  fuel_date TEXT NOT NULL,
  distance_km REAL NOT NULL DEFAULT 0 CHECK (distance_km >= 0 AND distance_km <= 5000),
  liters_filled REAL NOT NULL DEFAULT 0 CHECK (liters_filled >= 0 AND liters_filled <= 5000),
  unit_price REAL NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  total_cost REAL NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
  notes TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (vehicle_id, fuel_date),
  CHECK (distance_km > 0 OR liters_filled > 0 OR trim(notes) <> ''),
  CHECK (abs(total_cost - (liters_filled * unit_price)) < 0.01)
);

CREATE INDEX vehicle_daily_fuel_entries_date_idx
  ON vehicle_daily_fuel_entries (fuel_date);
CREATE INDEX vehicle_daily_fuel_entries_vehicle_date_idx
  ON vehicle_daily_fuel_entries (vehicle_id, fuel_date);

CREATE TRIGGER fleet_maintenance_company_vehicle_insert
BEFORE INSERT ON vehicle_maintenance_records
WHEN COALESCE((SELECT ownership FROM vehicles WHERE id = NEW.vehicle_id), '') <> 'owned'
BEGIN
  SELECT RAISE(ABORT, 'Fleet assets require a company-owned vehicle');
END;

CREATE TRIGGER fleet_parts_company_vehicle_insert
BEFORE INSERT ON vehicle_asset_parts
WHEN COALESCE((SELECT ownership FROM vehicles WHERE id = NEW.vehicle_id), '') <> 'owned'
BEGIN
  SELECT RAISE(ABORT, 'Fleet assets require a company-owned vehicle');
END;

CREATE TRIGGER fleet_fuel_company_vehicle_insert
BEFORE INSERT ON vehicle_daily_fuel_entries
WHEN COALESCE((SELECT ownership FROM vehicles WHERE id = NEW.vehicle_id), '') <> 'owned'
BEGIN
  SELECT RAISE(ABORT, 'Fleet fuel requires a company-owned vehicle');
END;

CREATE TRIGGER fleet_maintenance_company_vehicle_update
BEFORE UPDATE OF vehicle_id ON vehicle_maintenance_records
WHEN COALESCE((SELECT ownership FROM vehicles WHERE id = NEW.vehicle_id), '') <> 'owned'
BEGIN
  SELECT RAISE(ABORT, 'Fleet assets require a company-owned vehicle');
END;

CREATE TRIGGER fleet_parts_company_vehicle_update
BEFORE UPDATE OF vehicle_id ON vehicle_asset_parts
WHEN COALESCE((SELECT ownership FROM vehicles WHERE id = NEW.vehicle_id), '') <> 'owned'
BEGIN
  SELECT RAISE(ABORT, 'Fleet assets require a company-owned vehicle');
END;

CREATE TRIGGER fleet_fuel_company_vehicle_update
BEFORE UPDATE OF vehicle_id ON vehicle_daily_fuel_entries
WHEN COALESCE((SELECT ownership FROM vehicles WHERE id = NEW.vehicle_id), '') <> 'owned'
BEGIN
  SELECT RAISE(ABORT, 'Fleet fuel requires a company-owned vehicle');
END;

CREATE TRIGGER vehicles_preserve_fleet_ownership
BEFORE UPDATE OF ownership ON vehicles
WHEN OLD.ownership = 'owned'
  AND NEW.ownership <> 'owned'
  AND (
    EXISTS (SELECT 1 FROM vehicle_maintenance_records WHERE vehicle_id = OLD.id)
    OR EXISTS (SELECT 1 FROM vehicle_asset_parts WHERE vehicle_id = OLD.id)
    OR EXISTS (SELECT 1 FROM vehicle_daily_fuel_entries WHERE vehicle_id = OLD.id)
  )
BEGIN
  SELECT RAISE(ABORT, 'Cannot change ownership while fleet history exists');
END;

INSERT OR IGNORE INTO permissions (id, code, description, created_at) VALUES
  ('fleet-assets-view', 'fleet.assets.view', 'عرض أصول وقطع سيارات الشركة', datetime('now')),
  ('fleet-assets-manage', 'fleet.assets.manage', 'إدارة أصول وصيانة سيارات الشركة', datetime('now')),
  ('fleet-fuel-view', 'fleet.fuel.view', 'عرض دفتر مازوت سيارات الشركة', datetime('now')),
  ('fleet-fuel-manage', 'fleet.fuel.manage', 'تسجيل وتعديل دفتر المازوت', datetime('now')),
  ('fleet-reports', 'fleet.reports', 'عرض تقارير استهلاك الأسطول', datetime('now'));

INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles CROSS JOIN permissions
WHERE roles.name IN ('Admin', 'Manager', 'Maintenance')
  AND permissions.code IN ('fleet.assets.view', 'fleet.assets.manage', 'fleet.fuel.view', 'fleet.fuel.manage', 'fleet.reports');

INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles CROSS JOIN permissions
WHERE roles.name = 'Viewer'
  AND permissions.code IN ('fleet.assets.view', 'fleet.fuel.view');

INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles CROSS JOIN permissions
WHERE roles.name = 'Accountant'
  AND permissions.code IN ('fleet.fuel.view', 'fleet.reports');
