-- Store the commercial make/model separately from the internal fleet number.
-- Existing vehicles remain valid and can be classified gradually.
ALTER TABLE vehicles ADD COLUMN model_name TEXT NOT NULL DEFAULT '';
ALTER TABLE vehicles ADD COLUMN search_model_name TEXT;

UPDATE vehicles
SET search_model_name = lower(trim(model_name))
WHERE search_model_name IS NULL;

CREATE INDEX IF NOT EXISTS vehicles_search_model_name_idx
ON vehicles (search_model_name);
