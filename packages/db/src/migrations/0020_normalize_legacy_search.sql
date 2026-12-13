-- Backfill normalized search fields for legacy data
-- Migration: 0020_normalize_legacy_search.sql

-- Customers: normalize existing search_name
UPDATE customers SET search_name = lower(trim(name)) WHERE search_name IS NULL OR search_name = '';

-- Projects: normalize existing search_name
UPDATE projects SET search_name = lower(trim(name)) WHERE search_name IS NULL OR search_name = '';

-- Drivers: normalize existing search_name
UPDATE drivers SET search_name = lower(trim(name)) WHERE search_name IS NULL OR search_name = '';

-- Vehicles: normalize existing search_vehicle_no and search_plate_no
UPDATE vehicles SET search_vehicle_no = lower(trim(vehicle_no)), search_plate_no = lower(trim(plate_no)) WHERE search_vehicle_no IS NULL OR search_vehicle_no = '';

-- Concrete Grades: normalize existing search_name
UPDATE concrete_grades SET search_name = lower(trim(name)) WHERE search_name IS NULL OR search_name = '';

-- Pump Types: normalize existing search_name
UPDATE pump_types SET search_name = lower(trim(name)) WHERE search_name IS NULL OR search_name = '';

-- Delegates: normalize existing search_name
UPDATE delegates SET search_name = lower(trim(name)) WHERE search_name IS NULL OR search_name = '';

-- Cast Elements: normalize existing search_name
UPDATE cast_elements SET search_name = lower(trim(name)) WHERE search_name IS NULL OR search_name = '';

-- Mixtures: normalize existing search_name
UPDATE mixtures SET search_name = lower(trim(name)) WHERE search_name IS NULL OR search_name = '';
