CREATE TABLE `pump_types` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`status` text DEFAULT 'ACTIVE' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);

CREATE UNIQUE INDEX `pump_types_name_unique` ON `pump_types` (`name`);

ALTER TABLE `orders` ADD COLUMN `pump_type_id` text REFERENCES `pump_types`(`id`) ON DELETE SET NULL;
