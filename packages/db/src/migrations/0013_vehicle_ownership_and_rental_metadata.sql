ALTER TABLE `vehicles`
  ADD COLUMN `rental_owner_name` TEXT NOT NULL DEFAULT '';

ALTER TABLE `vehicles`
  ADD COLUMN `rental_start_date` TEXT NOT NULL DEFAULT '';

ALTER TABLE `vehicles`
  ADD COLUMN `rental_end_date` TEXT NOT NULL DEFAULT '';

UPDATE `vehicles`
SET `ownership` = CASE
  WHEN lower(trim(`ownership`)) IN ('rented', 'rent') THEN 'rented'
  WHEN trim(`ownership`) IN ('مستأجرة', 'مؤجرة', 'إيجار', 'ايجار') THEN 'rented'
  WHEN `ownership` LIKE '%ستأجر%' OR `ownership` LIKE '%مؤجر%' THEN 'rented'
  WHEN `ownership` LIKE '%إيجار%' OR `ownership` LIKE '%ايجار%' THEN 'rented'
  ELSE 'owned'
END;
