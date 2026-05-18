CREATE TABLE `delegates` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL DEFAULT '',
	`status` text NOT NULL DEFAULT 'ACTIVE',
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);

CREATE UNIQUE INDEX `delegates_name_unique` ON `delegates` (`name`);

ALTER TABLE `orders` ADD COLUMN `delegate_id` text REFERENCES `delegates`(`id`) ON DELETE SET NULL;
