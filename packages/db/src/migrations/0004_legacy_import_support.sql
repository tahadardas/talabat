-- 1. Create Import Management Tables
CREATE TABLE IF NOT EXISTS `import_batches` (
    `id` TEXT PRIMARY KEY NOT NULL,
    `batch_type` TEXT NOT NULL,
    `orders_file_name` TEXT,
    `tickets_file_name` TEXT,
    `status` TEXT NOT NULL,
    `is_dry_run` INTEGER NOT NULL DEFAULT 0,
    `total_orders` INTEGER NOT NULL DEFAULT 0,
    `total_tickets` INTEGER NOT NULL DEFAULT 0,
    `imported_orders` INTEGER NOT NULL DEFAULT 0,
    `imported_tickets` INTEGER NOT NULL DEFAULT 0,
    `unmatched_tickets` INTEGER NOT NULL DEFAULT 0,
    `warnings_count` INTEGER NOT NULL DEFAULT 0,
    `errors_count` INTEGER NOT NULL DEFAULT 0,
    `started_by` TEXT NOT NULL,
    `started_at` TEXT NOT NULL,
    `completed_at` TEXT,
    `notes` TEXT,
    `created_at` TEXT NOT NULL,
    `updated_at` TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS `import_errors` (
    `id` TEXT PRIMARY KEY NOT NULL,
    `import_batch_id` TEXT NOT NULL REFERENCES `import_batches`(`id`) ON DELETE CASCADE,
    `file_type` TEXT,
    `row_number` INTEGER,
    `severity` TEXT NOT NULL,
    `code` TEXT,
    `message` TEXT NOT NULL,
    `raw_data_json` TEXT,
    `created_at` TEXT NOT NULL,
    `updated_at` TEXT NOT NULL
);

-- 2. Add Cast Elements Table (Missed in previous migrations)
CREATE TABLE IF NOT EXISTS `cast_elements` (
    `id` TEXT PRIMARY KEY NOT NULL,
    `name` TEXT NOT NULL,
    `status` TEXT NOT NULL DEFAULT 'ACTIVE',
    `created_at` TEXT NOT NULL,
    `updated_at` TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS `cast_elements_name_unique` ON `cast_elements` (`name`);
ALTER TABLE `orders` ADD COLUMN `cast_element_id` TEXT REFERENCES `cast_elements`(`id`) ON DELETE SET NULL;

-- 3. Add Legacy Support Columns to Catalog Tables
ALTER TABLE `customers` ADD COLUMN `legacy_source` TEXT;
ALTER TABLE `customers` ADD COLUMN `imported_at` TEXT;

ALTER TABLE `projects` ADD COLUMN `legacy_source` TEXT;
ALTER TABLE `projects` ADD COLUMN `imported_at` TEXT;

ALTER TABLE `drivers` ADD COLUMN `legacy_source` TEXT;
ALTER TABLE `drivers` ADD COLUMN `imported_at` TEXT;

ALTER TABLE `vehicles` ADD COLUMN `legacy_source` TEXT;
ALTER TABLE `vehicles` ADD COLUMN `imported_at` TEXT;

ALTER TABLE `concrete_grades` ADD COLUMN `legacy_source` TEXT;
ALTER TABLE `concrete_grades` ADD COLUMN `imported_at` TEXT;

-- 4. Add Legacy Support Columns to Operations Tables
ALTER TABLE `orders` ADD COLUMN `legacy_order_id` TEXT;
ALTER TABLE `orders` ADD COLUMN `legacy_source` TEXT;
ALTER TABLE `orders` ADD COLUMN `imported_at` TEXT;
ALTER TABLE `orders` ADD COLUMN `import_batch_id` TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS `orders_legacy_unique` ON `orders` (`legacy_source`, `legacy_order_id`);

ALTER TABLE `delivery_tickets` ADD COLUMN `legacy_ticket_no` TEXT;
ALTER TABLE `delivery_tickets` ADD COLUMN `legacy_source` TEXT;
ALTER TABLE `delivery_tickets` ADD COLUMN `imported_at` TEXT;
ALTER TABLE `delivery_tickets` ADD COLUMN `import_batch_id` TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS `delivery_tickets_legacy_unique` ON `delivery_tickets` (`legacy_source`, `legacy_ticket_no`);

-- 5. Add Legacy Support Columns to Cement Tables
ALTER TABLE `cement_stock_movements` ADD COLUMN `affects_balance` INTEGER NOT NULL DEFAULT 1;
ALTER TABLE `cement_stock_movements` ADD COLUMN `legacy_source` TEXT;
ALTER TABLE `cement_stock_movements` ADD COLUMN `import_batch_id` TEXT;
