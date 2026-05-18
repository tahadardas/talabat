-- 1. Add Search and Usage columns to Catalog Tables

-- Customers
ALTER TABLE `customers` ADD COLUMN `search_name` TEXT;
ALTER TABLE `customers` ADD COLUMN `usage_count` INTEGER NOT NULL DEFAULT 0;
ALTER TABLE `customers` ADD COLUMN `last_used_at` TEXT;
CREATE INDEX IF NOT EXISTS `customers_search_name_idx` ON `customers` (`search_name`);

-- Projects
ALTER TABLE `projects` ADD COLUMN `search_name` TEXT;
ALTER TABLE `projects` ADD COLUMN `usage_count` INTEGER NOT NULL DEFAULT 0;
ALTER TABLE `projects` ADD COLUMN `last_used_at` TEXT;
CREATE INDEX IF NOT EXISTS `projects_search_name_idx` ON `projects` (`search_name`);

-- Drivers
ALTER TABLE `drivers` ADD COLUMN `search_name` TEXT;
ALTER TABLE `drivers` ADD COLUMN `usage_count` INTEGER NOT NULL DEFAULT 0;
ALTER TABLE `drivers` ADD COLUMN `last_used_at` TEXT;

-- Vehicles
ALTER TABLE `vehicles` ADD COLUMN `search_vehicle_no` TEXT;
ALTER TABLE `vehicles` ADD COLUMN `search_plate_no` TEXT;
ALTER TABLE `vehicles` ADD COLUMN `usage_count` INTEGER NOT NULL DEFAULT 0;
ALTER TABLE `vehicles` ADD COLUMN `last_used_at` TEXT;
CREATE INDEX IF NOT EXISTS `vehicles_search_no_idx` ON `vehicles` (`search_vehicle_no`);
CREATE INDEX IF NOT EXISTS `vehicles_search_plate_idx` ON `vehicles` (`search_plate_no`);

-- Concrete Grades
ALTER TABLE `concrete_grades` ADD COLUMN `search_name` TEXT;
ALTER TABLE `concrete_grades` ADD COLUMN `usage_count` INTEGER NOT NULL DEFAULT 0;
ALTER TABLE `concrete_grades` ADD COLUMN `last_used_at` TEXT;
CREATE INDEX IF NOT EXISTS `concrete_grades_search_name_idx` ON `concrete_grades` (`search_name`);

-- Pump Types
ALTER TABLE `pump_types` ADD COLUMN `search_name` TEXT;
ALTER TABLE `pump_types` ADD COLUMN `usage_count` INTEGER NOT NULL DEFAULT 0;
ALTER TABLE `pump_types` ADD COLUMN `last_used_at` TEXT;
CREATE INDEX IF NOT EXISTS `pump_types_search_name_idx` ON `pump_types` (`search_name`);

-- Delegates
ALTER TABLE `delegates` ADD COLUMN `search_name` TEXT;
ALTER TABLE `delegates` ADD COLUMN `usage_count` INTEGER NOT NULL DEFAULT 0;
ALTER TABLE `delegates` ADD COLUMN `last_used_at` TEXT;
CREATE INDEX IF NOT EXISTS `delegates_search_name_idx` ON `delegates` (`search_name`);

-- Cast Elements
ALTER TABLE `cast_elements` ADD COLUMN `search_name` TEXT;
ALTER TABLE `cast_elements` ADD COLUMN `usage_count` INTEGER NOT NULL DEFAULT 0;
ALTER TABLE `cast_elements` ADD COLUMN `last_used_at` TEXT;
CREATE INDEX IF NOT EXISTS `cast_elements_search_name_idx` ON `cast_elements` (`search_name`);

-- 2. Initialize existing data (Basic copy, proper normalization will happen on next update)
UPDATE `customers` SET `search_name` = `name` WHERE `search_name` IS NULL;
UPDATE `projects` SET `search_name` = `name` WHERE `search_name` IS NULL;
UPDATE `drivers` SET `search_name` = `name` WHERE `search_name` IS NULL;
UPDATE `vehicles` SET `search_vehicle_no` = `vehicle_no`, `search_plate_no` = `plate_no` WHERE `search_vehicle_no` IS NULL;
UPDATE `concrete_grades` SET `search_name` = `name` WHERE `search_name` IS NULL;
UPDATE `pump_types` SET `search_name` = `name` WHERE `search_name` IS NULL;
UPDATE `delegates` SET `search_name` = `name` WHERE `search_name` IS NULL;
UPDATE `cast_elements` SET `search_name` = `name` WHERE `search_name` IS NULL;
