ALTER TABLE vehicles ADD COLUMN pump_type_id TEXT REFERENCES pump_types(id) ON DELETE SET NULL;
