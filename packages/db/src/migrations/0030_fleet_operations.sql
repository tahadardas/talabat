-- Fleet operations: record edits, audited voids, odometer readings, attachments,
-- richer fuel entries, fleet settings and unification of legacy oil changes.

-- 1) Maintenance records: allow OIL_CHANGE and add audited void/legacy columns.
-- The ownership guard trigger references the tables rebuilt below, so it is
-- recreated at the end of the file.
DROP TRIGGER IF EXISTS vehicles_preserve_fleet_ownership;

CREATE TABLE vehicle_maintenance_records_new (
  id TEXT PRIMARY KEY,
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
  maintenance_type TEXT NOT NULL CHECK (maintenance_type IN ('PREVENTIVE', 'REPAIR', 'INSPECTION', 'TIRES', 'BATTERY', 'ACCIDENT', 'OIL_CHANGE', 'OTHER')),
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
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'VOIDED')),
  voided_at TEXT,
  voided_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  void_reason TEXT NOT NULL DEFAULT '',
  legacy_source TEXT,
  legacy_id TEXT,
  CHECK (next_due_date IS NULL OR next_due_date >= performed_at),
  CHECK (
    (status = 'ACTIVE' AND voided_at IS NULL AND trim(void_reason) = '')
    OR
    (status = 'VOIDED' AND voided_at IS NOT NULL AND trim(void_reason) <> '')
  )
);

INSERT INTO vehicle_maintenance_records_new (
  id, vehicle_id, maintenance_type, title, performed_at, odometer_km, workshop, invoice_no, cost,
  description, next_due_date, next_due_odometer_km, created_by, updated_by, created_at, updated_at,
  status, voided_at, voided_by, void_reason, legacy_source, legacy_id
)
SELECT
  id, vehicle_id, maintenance_type, title, performed_at, odometer_km, workshop, invoice_no, cost,
  description, next_due_date, next_due_odometer_km, created_by, updated_by, created_at, updated_at,
  'ACTIVE', NULL, NULL, '', NULL, NULL
FROM vehicle_maintenance_records;

DROP TABLE vehicle_maintenance_records;
ALTER TABLE vehicle_maintenance_records_new RENAME TO vehicle_maintenance_records;

CREATE INDEX vehicle_maintenance_records_vehicle_date_idx
  ON vehicle_maintenance_records (vehicle_id, performed_at);
CREATE INDEX vehicle_maintenance_records_next_due_date_idx
  ON vehicle_maintenance_records (next_due_date);
CREATE INDEX vehicle_maintenance_records_status_idx
  ON vehicle_maintenance_records (status);

CREATE TRIGGER fleet_maintenance_company_vehicle_insert
BEFORE INSERT ON vehicle_maintenance_records
WHEN COALESCE((SELECT ownership FROM vehicles WHERE id = NEW.vehicle_id), '') <> 'owned'
BEGIN
  SELECT RAISE(ABORT, 'Fleet assets require a company-owned vehicle');
END;

CREATE TRIGGER fleet_maintenance_company_vehicle_update
BEFORE UPDATE OF vehicle_id ON vehicle_maintenance_records
WHEN COALESCE((SELECT ownership FROM vehicles WHERE id = NEW.vehicle_id), '') <> 'owned'
BEGIN
  SELECT RAISE(ABORT, 'Fleet assets require a company-owned vehicle');
END;

-- 2) Parts: add audited VOIDED status without losing removal history.
CREATE TABLE vehicle_asset_parts_new (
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
  status TEXT NOT NULL DEFAULT 'INSTALLED' CHECK (status IN ('INSTALLED', 'REMOVED', 'VOIDED')),
  removed_at TEXT,
  removed_odometer_km INTEGER CHECK (removed_odometer_km IS NULL OR removed_odometer_km >= installed_odometer_km),
  removal_reason TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  voided_at TEXT,
  voided_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  void_reason TEXT NOT NULL DEFAULT '',
  CHECK (warranty_until IS NULL OR warranty_until >= installed_at),
  CHECK (
    (status = 'INSTALLED' AND removed_at IS NULL AND removed_odometer_km IS NULL AND voided_at IS NULL AND trim(void_reason) = '')
    OR
    (status = 'REMOVED' AND removed_at IS NOT NULL AND removed_at >= installed_at AND trim(removal_reason) <> '' AND voided_at IS NULL AND trim(void_reason) = '')
    OR
    (status = 'VOIDED' AND removed_at IS NULL AND removed_odometer_km IS NULL AND voided_at IS NOT NULL AND trim(void_reason) <> '')
  )
);

INSERT INTO vehicle_asset_parts_new (
  id, vehicle_id, maintenance_record_id, part_name, category, part_number, serial_number, manufacturer,
  installed_at, installed_odometer_km, cost, supplier, warranty_until, status, removed_at,
  removed_odometer_km, removal_reason, notes, created_by, updated_by, created_at, updated_at,
  voided_at, voided_by, void_reason
)
SELECT
  id, vehicle_id, maintenance_record_id, part_name, category, part_number, serial_number, manufacturer,
  installed_at, installed_odometer_km, cost, supplier, warranty_until, status, removed_at,
  removed_odometer_km, removal_reason, notes, created_by, updated_by, created_at, updated_at,
  NULL, NULL, ''
FROM vehicle_asset_parts;

DROP TABLE vehicle_asset_parts;
ALTER TABLE vehicle_asset_parts_new RENAME TO vehicle_asset_parts;

CREATE INDEX vehicle_asset_parts_vehicle_status_idx
  ON vehicle_asset_parts (vehicle_id, status);
CREATE INDEX vehicle_asset_parts_serial_idx
  ON vehicle_asset_parts (serial_number);
CREATE INDEX vehicle_asset_parts_warranty_idx
  ON vehicle_asset_parts (warranty_until)
  WHERE status = 'INSTALLED';
CREATE UNIQUE INDEX vehicle_asset_parts_active_serial_unique
  ON vehicle_asset_parts (serial_number)
  WHERE status = 'INSTALLED' AND serial_number <> '';

CREATE TRIGGER fleet_parts_company_vehicle_insert
BEFORE INSERT ON vehicle_asset_parts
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

-- 3) Fuel ledger: void support, invoice fields and manual distance outside tickets.
ALTER TABLE vehicle_daily_fuel_entries ADD COLUMN status TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE vehicle_daily_fuel_entries ADD COLUMN voided_at TEXT;
ALTER TABLE vehicle_daily_fuel_entries ADD COLUMN voided_by TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE vehicle_daily_fuel_entries ADD COLUMN void_reason TEXT NOT NULL DEFAULT '';
ALTER TABLE vehicle_daily_fuel_entries ADD COLUMN station TEXT NOT NULL DEFAULT '';
ALTER TABLE vehicle_daily_fuel_entries ADD COLUMN supplier_name TEXT NOT NULL DEFAULT '';
ALTER TABLE vehicle_daily_fuel_entries ADD COLUMN invoice_no TEXT NOT NULL DEFAULT '';
ALTER TABLE vehicle_daily_fuel_entries ADD COLUMN fuel_type TEXT NOT NULL DEFAULT 'DIESEL';
ALTER TABLE vehicle_daily_fuel_entries ADD COLUMN fueled_by_name TEXT NOT NULL DEFAULT '';
ALTER TABLE vehicle_daily_fuel_entries ADD COLUMN manual_distance_km REAL NOT NULL DEFAULT 0;

CREATE INDEX vehicle_daily_fuel_entries_status_idx
  ON vehicle_daily_fuel_entries (status, fuel_date);

-- 4) Odometer readings: the trust source for distance and due alarms.
CREATE TABLE vehicle_odometer_readings (
  id TEXT PRIMARY KEY,
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
  reading_date TEXT NOT NULL,
  odometer_km INTEGER NOT NULL CHECK (odometer_km >= 0),
  source TEXT NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('MANUAL', 'MAINTENANCE', 'PART', 'FUEL')),
  entity_type TEXT CHECK (entity_type IS NULL OR entity_type IN ('MAINTENANCE', 'PART', 'FUEL')),
  entity_id TEXT,
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'VOIDED')),
  voided_at TEXT,
  voided_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  void_reason TEXT NOT NULL DEFAULT '',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (
    (status = 'ACTIVE' AND voided_at IS NULL AND trim(void_reason) = '')
    OR
    (status = 'VOIDED' AND voided_at IS NOT NULL AND trim(void_reason) <> '')
  )
);

CREATE INDEX vehicle_odometer_readings_vehicle_date_idx
  ON vehicle_odometer_readings (vehicle_id, reading_date);
CREATE UNIQUE INDEX vehicle_odometer_readings_entity_unique
  ON vehicle_odometer_readings (entity_type, entity_id)
  WHERE entity_type IS NOT NULL AND entity_id IS NOT NULL;

CREATE TRIGGER fleet_odometer_company_vehicle_insert
BEFORE INSERT ON vehicle_odometer_readings
WHEN COALESCE((SELECT ownership FROM vehicles WHERE id = NEW.vehicle_id), '') <> 'owned'
BEGIN
  SELECT RAISE(ABORT, 'Fleet assets require a company-owned vehicle');
END;

-- 5) Invoice attachments for maintenance records and parts (stored in the database
-- so LAN clients can open them from any workstation).
CREATE TABLE vehicle_fleet_attachments (
  id TEXT PRIMARY KEY,
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('MAINTENANCE', 'PART')),
  entity_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 1572864),
  data_base64 TEXT NOT NULL,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX vehicle_fleet_attachments_entity_idx
  ON vehicle_fleet_attachments (entity_type, entity_id);
CREATE INDEX vehicle_fleet_attachments_vehicle_idx
  ON vehicle_fleet_attachments (vehicle_id);

-- 6) Fleet settings singleton (trip distance factor for fuel efficiency).
CREATE TABLE fleet_settings (
  id TEXT PRIMARY KEY,
  trip_distance_factor REAL NOT NULL DEFAULT 1 CHECK (trip_distance_factor >= 1 AND trip_distance_factor <= 5),
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO fleet_settings (id, trip_distance_factor, updated_by, updated_at)
VALUES ('default', 1, NULL, datetime('now'));

-- 7) Unify legacy oil changes into maintenance history (no data is moved or deleted
-- from vehicle_oil_changes; each legacy row gets exactly one maintenance mirror).
INSERT INTO vehicle_maintenance_records (
  id, vehicle_id, maintenance_type, title, performed_at, odometer_km, workshop, invoice_no, cost,
  description, next_due_date, next_due_odometer_km, created_by, updated_by, created_at, updated_at,
  status, voided_at, voided_by, void_reason, legacy_source, legacy_id
)
SELECT
  lower(hex(randomblob(16))), o.vehicle_id, 'OIL_CHANGE', 'غيار زيت', o.changed_at, o.odometer_km,
  '', '', 0, o.notes, NULL, NULL, o.created_by, o.created_by, o.created_at, o.updated_at,
  'ACTIVE', NULL, NULL, '', 'vehicle_oil_changes', o.id
FROM vehicle_oil_changes o
WHERE NOT EXISTS (
  SELECT 1 FROM vehicle_maintenance_records m
  WHERE m.legacy_source = 'vehicle_oil_changes' AND m.legacy_id = o.id
);

-- New oil changes recorded from the legacy maintenance screen are mirrored into
-- the unified fleet history automatically (owned vehicles only).
CREATE TRIGGER vehicle_oil_changes_fleet_mirror
AFTER INSERT ON vehicle_oil_changes
WHEN COALESCE((SELECT ownership FROM vehicles WHERE id = NEW.vehicle_id), '') = 'owned'
BEGIN
  INSERT INTO vehicle_maintenance_records (
    id, vehicle_id, maintenance_type, title, performed_at, odometer_km, workshop, invoice_no, cost,
    description, next_due_date, next_due_odometer_km, created_by, updated_by, created_at, updated_at,
    status, voided_at, voided_by, void_reason, legacy_source, legacy_id
  ) VALUES (
    lower(hex(randomblob(16))), NEW.vehicle_id, 'OIL_CHANGE', 'غيار زيت', NEW.changed_at, NEW.odometer_km,
    '', '', 0, NEW.notes, NULL, NULL, NEW.created_by, NEW.created_by, NEW.created_at, NEW.updated_at,
    'ACTIVE', NULL, NULL, '', 'vehicle_oil_changes', NEW.id
  );
END;

-- Restore the ownership guard with odometer history included.
CREATE TRIGGER vehicles_preserve_fleet_ownership
BEFORE UPDATE OF ownership ON vehicles
WHEN OLD.ownership = 'owned'
  AND NEW.ownership <> 'owned'
  AND (
    EXISTS (SELECT 1 FROM vehicle_maintenance_records WHERE vehicle_id = OLD.id)
    OR EXISTS (SELECT 1 FROM vehicle_asset_parts WHERE vehicle_id = OLD.id)
    OR EXISTS (SELECT 1 FROM vehicle_daily_fuel_entries WHERE vehicle_id = OLD.id)
    OR EXISTS (SELECT 1 FROM vehicle_odometer_readings WHERE vehicle_id = OLD.id)
  )
BEGIN
  SELECT RAISE(ABORT, 'Cannot change ownership while fleet history exists');
END;

-- 8) Separate financial visibility for fleet costs.INSERT OR IGNORE INTO permissions (id, code, description, created_at)
VALUES (lower(hex(randomblob(16))), 'fleet.costs.view', 'عرض تكاليف أصول ومازوت الأسطول', datetime('now'));

INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles CROSS JOIN permissions
WHERE roles.name IN ('Admin', 'Manager', 'Accountant', 'Maintenance')
  AND permissions.code = 'fleet.costs.view';
