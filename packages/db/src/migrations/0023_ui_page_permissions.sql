-- Separate interface visibility from operational authorization.
-- Permission identifiers are generated locally and remain opaque application IDs.
INSERT OR IGNORE INTO permissions (id, code, description, created_at) VALUES
  (lower(hex(randomblob(16))), 'ui.dashboard', 'إظهار واجهة الرئيسية', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.orders', 'إظهار واجهة التشغيل اليومي', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.customers', 'إظهار واجهة الزبائن', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.projects', 'إظهار واجهة المشاريع', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.vehicles', 'إظهار واجهة السيارات', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.drivers', 'إظهار واجهة السائقين', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.grades', 'إظهار واجهة العيارات', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.mixtures', 'إظهار واجهة الخلطات', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.cement', 'إظهار واجهة حركة الإسمنت', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.maintenance', 'إظهار واجهة الصيانة والزيت', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.fleet_assets', 'إظهار واجهة أصول وأسطول الشركة', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.leased_out', 'إظهار واجهة تأجير الآليات للغير', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.accountant_report', 'إظهار تقرير الإنتاج المرحّل', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.vehicle_report', 'إظهار تقرير السيارات', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.pump_report', 'إظهار تقرير المضخات', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.rental_report', 'إظهار تقرير المستأجرات', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.cement_report', 'إظهار تقرير الإسمنت', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.print_templates', 'إظهار واجهة قوالب الطباعة', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.pump_types', 'إظهار واجهة أنواع الصب', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.delegates', 'إظهار واجهة المعتمدين والمندوبين', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.cast_elements', 'إظهار واجهة العناصر المصبوبة', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.users_roles', 'إظهار واجهة المستخدمين والصلاحيات', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.legacy_import', 'إظهار واجهة استيراد البيانات', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.network', 'إظهار واجهة الشبكة والأجهزة', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.settings', 'إظهار واجهة إعدادات النظام', datetime('now'));

-- Admin is a recovery role and always receives every interface.
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles CROSS JOIN permissions
WHERE roles.name = 'Admin' AND permissions.code LIKE 'ui.%';

-- Existing roles receive interface visibility derived once from their current
-- operational permissions, so upgrading does not unexpectedly blank their menu.
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT DISTINCT rp.role_id, ui.id
FROM role_permissions rp
JOIN permissions op ON op.id = rp.permission_id
JOIN permissions ui ON ui.code = CASE
  WHEN op.code = 'orders.view' THEN 'ui.dashboard'
  WHEN op.code = 'cement.view' THEN 'ui.cement'
  WHEN op.code = 'maintenance.view' THEN 'ui.maintenance'
  WHEN op.code = 'fleet.assets.view' THEN 'ui.fleet_assets'
  WHEN op.code = 'templates.view' THEN 'ui.print_templates'
  WHEN op.code = 'users.view' THEN 'ui.users_roles'
  WHEN op.code = 'network.diagnostics' THEN 'ui.network'
  WHEN op.code = 'settings.edit' THEN 'ui.settings'
END
WHERE op.code IN ('orders.view','cement.view','maintenance.view','fleet.assets.view','templates.view','users.view','network.diagnostics','settings.edit');

INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT DISTINCT rp.role_id, ui.id
FROM role_permissions rp
JOIN permissions op ON op.id = rp.permission_id
JOIN permissions ui ON (
  (op.code = 'orders.view' AND ui.code IN ('ui.orders','ui.customers','ui.projects','ui.grades','ui.mixtures')) OR
  (op.code = 'vehicles.view' AND ui.code IN ('ui.vehicles','ui.drivers','ui.leased_out')) OR
  (op.code = 'reports.view' AND ui.code IN ('ui.accountant_report','ui.pump_report','ui.rental_report')) OR
  (op.code = 'vehicles.reports' AND ui.code = 'ui.vehicle_report') OR
  (op.code = 'cement.view_balance' AND ui.code = 'ui.cement_report') OR
  (op.code = 'settings.edit' AND ui.code IN ('ui.pump_types','ui.delegates','ui.cast_elements','ui.legacy_import'))
)
WHERE op.code IN ('orders.view','vehicles.view','reports.view','vehicles.reports','cement.view_balance','settings.edit');
