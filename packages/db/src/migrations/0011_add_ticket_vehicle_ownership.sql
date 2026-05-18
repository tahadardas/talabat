ALTER TABLE `delivery_tickets`
  ADD COLUMN `vehicle_ownership` TEXT NOT NULL DEFAULT 'owned';

UPDATE `delivery_tickets`
SET `vehicle_ownership` = 'rented'
WHERE `vehicle_id` IN (
  SELECT `id`
  FROM `vehicles`
  WHERE lower(`ownership`) IN ('rented', 'rent')
     OR `ownership` IN ('مستأجرة', 'مؤجرة', 'إيجار', 'ايجار')
     OR `ownership` LIKE '%إيجار%'
     OR `ownership` LIKE '%ايجار%'
);
