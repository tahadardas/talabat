-- Searchable orders and delivery-ticket reports.
INSERT OR IGNORE INTO permissions (id, code, description, created_at) VALUES
  (lower(hex(randomblob(16))), 'ui.orders_report', 'إظهار تقرير الطلبيات', datetime('now')),
  (lower(hex(randomblob(16))), 'ui.tickets_report', 'إظهار تقرير الإيصالات', datetime('now'));

-- Administrators and managers always see reporting interfaces.
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles CROSS JOIN permissions
WHERE roles.name IN ('Admin', 'Manager') AND permissions.code IN ('ui.orders_report', 'ui.tickets_report');

-- Any role that can already view reports keeps its reporting menu intact.
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT DISTINCT rp.role_id, page.id
FROM role_permissions rp
JOIN permissions granted ON granted.id = rp.permission_id
JOIN permissions page ON page.code IN ('ui.orders_report', 'ui.tickets_report')
WHERE granted.code = 'reports.view';
