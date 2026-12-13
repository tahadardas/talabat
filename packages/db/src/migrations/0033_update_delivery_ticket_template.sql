-- Update default receipt template version to include customer phone and address
-- This migration runs before seed, ensuring the template definition is current.
UPDATE print_templates
SET paper_size = 'A5', orientation = 'LANDSCAPE', margin_mm = 0, logo_height = 12, updated_at = datetime('now')
WHERE code = 'DEFAULT_DELIVERY_TICKET';
