-- Add pump_ownership to orders table
ALTER TABLE `orders` ADD COLUMN `pump_ownership` TEXT NOT NULL DEFAULT 'owned';
