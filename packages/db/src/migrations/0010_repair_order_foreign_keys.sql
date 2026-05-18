PRAGMA foreign_keys = OFF;

CREATE TABLE `delivery_tickets_new` (
  `id` TEXT PRIMARY KEY,
  `ticket_no` INTEGER NOT NULL,
  `order_id` TEXT NOT NULL REFERENCES `orders`(`id`) ON DELETE RESTRICT,
  `ticket_date` TEXT NOT NULL,
  `departure_time` TEXT NOT NULL,
  `vehicle_id` TEXT NOT NULL REFERENCES `vehicles`(`id`) ON DELETE RESTRICT,
  `driver_id` TEXT NOT NULL REFERENCES `drivers`(`id`) ON DELETE RESTRICT,
  `delivered_quantity_m3` REAL NOT NULL,
  `ticket_distance_snapshot_km` REAL NOT NULL,
  `status` TEXT NOT NULL DEFAULT 'ACTIVE',
  `print_status` TEXT NOT NULL DEFAULT 'NOT_PRINTED',
  `print_count` INTEGER NOT NULL DEFAULT 0,
  `created_by` TEXT REFERENCES `users`(`id`) ON DELETE SET NULL,
  `updated_by` TEXT REFERENCES `users`(`id`) ON DELETE SET NULL,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  `legacy_ticket_no` TEXT,
  `legacy_source` TEXT,
  `imported_at` TEXT,
  `import_batch_id` TEXT,
  CHECK (`delivered_quantity_m3` > 0),
  CHECK (`ticket_distance_snapshot_km` >= 0),
  CHECK (`status` IN ('ACTIVE', 'CANCELLED')),
  CHECK (`print_status` IN ('NOT_PRINTED', 'PRINTED', 'REPRINTED')),
  CHECK (`print_count` >= 0)
);

INSERT INTO `delivery_tickets_new` (
  `id`, `ticket_no`, `order_id`, `ticket_date`, `departure_time`, `vehicle_id`, `driver_id`,
  `delivered_quantity_m3`, `ticket_distance_snapshot_km`, `status`, `print_status`, `print_count`,
  `created_by`, `updated_by`, `created_at`, `updated_at`,
  `legacy_ticket_no`, `legacy_source`, `imported_at`, `import_batch_id`
)
SELECT
  `id`, `ticket_no`, `order_id`, `ticket_date`, `departure_time`, `vehicle_id`, `driver_id`,
  `delivered_quantity_m3`, `ticket_distance_snapshot_km`, `status`, `print_status`, `print_count`,
  `created_by`, `updated_by`, `created_at`, `updated_at`,
  `legacy_ticket_no`, `legacy_source`, `imported_at`, `import_batch_id`
FROM `delivery_tickets`;

DROP TABLE `delivery_tickets`;
ALTER TABLE `delivery_tickets_new` RENAME TO `delivery_tickets`;

CREATE UNIQUE INDEX IF NOT EXISTS `delivery_tickets_ticket_no_unique` ON `delivery_tickets` (`ticket_no`);
CREATE INDEX IF NOT EXISTS `delivery_tickets_order_idx` ON `delivery_tickets` (`order_id`);
CREATE INDEX IF NOT EXISTS `delivery_tickets_vehicle_date_idx` ON `delivery_tickets` (`vehicle_id`, `ticket_date`);
CREATE UNIQUE INDEX IF NOT EXISTS `delivery_tickets_legacy_unique` ON `delivery_tickets` (`legacy_source`, `legacy_ticket_no`);

CREATE TABLE `cement_stock_movements_new` (
  `id` TEXT PRIMARY KEY,
  `occurred_at` TEXT NOT NULL,
  `direction` TEXT NOT NULL,
  `movement_type` TEXT NOT NULL,
  `quantity_kg` REAL NOT NULL,
  `order_id` TEXT REFERENCES `orders`(`id`) ON DELETE RESTRICT,
  `purchase_id` TEXT REFERENCES `cement_purchases`(`id`) ON DELETE RESTRICT,
  `notes` TEXT NOT NULL DEFAULT '',
  `created_by` TEXT REFERENCES `users`(`id`) ON DELETE SET NULL,
  `created_at` TEXT NOT NULL,
  `affects_balance` INTEGER NOT NULL DEFAULT 1,
  `legacy_source` TEXT,
  `import_batch_id` TEXT,
  CHECK (`direction` IN ('IN', 'OUT')),
  CHECK (`movement_type` IN ('PURCHASE', 'ORDER_POSTING', 'ORDER_UNPOSTING', 'ADJUSTMENT')),
  CHECK (`quantity_kg` > 0),
  CHECK (`affects_balance` IN (0, 1))
);

INSERT INTO `cement_stock_movements_new` (
  `id`, `occurred_at`, `direction`, `movement_type`, `quantity_kg`, `order_id`, `purchase_id`,
  `notes`, `created_by`, `created_at`, `affects_balance`, `legacy_source`, `import_batch_id`
)
SELECT
  `id`, `occurred_at`, `direction`, `movement_type`, `quantity_kg`, `order_id`, `purchase_id`,
  `notes`, `created_by`, `created_at`, `affects_balance`, `legacy_source`, `import_batch_id`
FROM `cement_stock_movements`;

DROP TABLE `cement_stock_movements`;
ALTER TABLE `cement_stock_movements_new` RENAME TO `cement_stock_movements`;

CREATE INDEX IF NOT EXISTS `cement_stock_movements_occurred_idx` ON `cement_stock_movements` (`occurred_at`);
CREATE INDEX IF NOT EXISTS `cement_stock_movements_order_idx` ON `cement_stock_movements` (`order_id`);
CREATE INDEX IF NOT EXISTS `cement_stock_movements_type_idx` ON `cement_stock_movements` (`movement_type`);

PRAGMA foreign_keys = ON;
