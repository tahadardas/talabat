-- 1. Create Mixtures Table
CREATE TABLE IF NOT EXISTS `mixtures` (
    `id` TEXT PRIMARY KEY NOT NULL,
    `name` TEXT NOT NULL,
    `cement_kg_per_m3` INTEGER NOT NULL,
    `status` TEXT NOT NULL DEFAULT 'ACTIVE',
    `created_at` TEXT NOT NULL,
    `updated_at` TEXT NOT NULL,
    `search_name` TEXT,
    `usage_count` INTEGER NOT NULL DEFAULT 0,
    `last_used_at` TEXT
);

-- 2. Create Indexes for Mixtures
CREATE UNIQUE INDEX IF NOT EXISTS `mixtures_name_unique` ON `mixtures` (`name`);
CREATE INDEX IF NOT EXISTS `mixtures_search_name_idx` ON `mixtures` (`search_name`);

-- 3. Add mixture_id to orders table
ALTER TABLE `orders` ADD COLUMN `mixture_id` TEXT REFERENCES `mixtures`(`id`) ON DELETE RESTRICT;
