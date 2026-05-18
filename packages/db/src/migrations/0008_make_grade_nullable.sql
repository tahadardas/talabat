PRAGMA foreign_keys = OFF;

-- 1. Rename existing orders table
ALTER TABLE `orders` RENAME TO `orders_old`;

-- 2. Create new orders table with NULLABLE concrete_grade_id
CREATE TABLE `orders` (
  `id` TEXT PRIMARY KEY,
  `order_no` INTEGER NOT NULL,
  `order_date` TEXT NOT NULL,
  `customer_id` TEXT NOT NULL REFERENCES `customers`(`id`) ON DELETE RESTRICT,
  `project_id` TEXT NOT NULL REFERENCES `projects`(`id`) ON DELETE RESTRICT,
  `concrete_grade_id` TEXT REFERENCES `concrete_grades`(`id`) ON DELETE RESTRICT,
  `mixture_id` TEXT REFERENCES `mixtures`(`id`) ON DELETE RESTRICT,
  `requested_quantity_m3` REAL NOT NULL,
  `distance_km` REAL NOT NULL,
  `pump_type` TEXT NOT NULL DEFAULT '',
  `pump_type_id` TEXT REFERENCES `pump_types`(`id`) ON DELETE SET NULL,
  `pump_ownership` TEXT NOT NULL DEFAULT 'owned',
  `delegate_id` TEXT REFERENCES `delegates`(`id`) ON DELETE SET NULL,
  `cast_element_id` TEXT REFERENCES `cast_elements`(`id`) ON DELETE SET NULL,
  `posting_status` TEXT NOT NULL DEFAULT 'DRAFT',
  `posted_at` TEXT,
  `posted_by` TEXT REFERENCES `users`(`id`) ON DELETE SET NULL,
  `unposted_at` TEXT,
  `unposted_by` TEXT REFERENCES `users`(`id`) ON DELETE SET NULL,
  `unpost_reason` TEXT NOT NULL DEFAULT '',
  `created_by` TEXT REFERENCES `users`(`id`) ON DELETE SET NULL,
  `updated_by` TEXT REFERENCES `users`(`id`) ON DELETE SET NULL,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  `legacy_order_id` TEXT,
  `legacy_source` TEXT,
  `imported_at` TEXT,
  `import_batch_id` TEXT,
  CHECK (requested_quantity_m3 > 0),
  CHECK (distance_km >= 0),
  CHECK (posting_status IN ('DRAFT', 'POSTED', 'UNPOSTED', 'CLOSED', 'CANCELLED'))
);

-- 3. Copy data from old orders table to new orders table
INSERT INTO `orders` (
  `id`, `order_no`, `order_date`, `customer_id`, `project_id`, `concrete_grade_id`, `mixture_id`,
  `requested_quantity_m3`, `distance_km`, `pump_type`, `pump_type_id`, `pump_ownership`,
  `delegate_id`, `cast_element_id`, `posting_status`, `posted_at`, `posted_by`,
  `unposted_at`, `unposted_by`, `unpost_reason`, `created_by`, `updated_by`,
  `created_at`, `updated_at`, `legacy_order_id`, `legacy_source`, `imported_at`, `import_batch_id`
)
SELECT 
  `id`, `order_no`, `order_date`, `customer_id`, `project_id`, `concrete_grade_id`, `mixture_id`,
  `requested_quantity_m3`, `distance_km`, `pump_type`, `pump_type_id`, `pump_ownership`,
  `delegate_id`, `cast_element_id`, `posting_status`, `posted_at`, `posted_by`,
  `unposted_at`, `unposted_by`, `unpost_reason`, `created_by`, `updated_by`,
  `created_at`, `updated_at`, `legacy_order_id`, `legacy_source`, `imported_at`, `import_batch_id`
FROM `orders_old`;

-- 4. Re-create indexes on new orders table
CREATE UNIQUE INDEX IF NOT EXISTS `orders_order_no_unique` ON `orders` (`order_no`);
CREATE INDEX IF NOT EXISTS `orders_order_date_idx` ON `orders` (`order_date`);
CREATE INDEX IF NOT EXISTS `orders_posting_status_idx` ON `orders` (`posting_status`);
CREATE INDEX IF NOT EXISTS `orders_customer_idx` ON `orders` (`customer_id`);
CREATE UNIQUE INDEX IF NOT EXISTS `orders_legacy_unique` ON `orders` (`legacy_source`, `legacy_order_id`);

-- 5. Drop the old table
DROP TABLE `orders_old`;

PRAGMA foreign_keys = ON;
