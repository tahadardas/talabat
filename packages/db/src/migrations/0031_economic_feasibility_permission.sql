-- Monthly economic feasibility page visibility.
INSERT OR IGNORE INTO permissions (id, code, description, created_at) VALUES
  (lower(hex(randomblob(16))), 'ui.economic_feasibility', 'إظهار واجهة الجدوى الاقتصادية الشهرية', datetime('now'));

-- Administrators and managers always see reporting interfaces.
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles CROSS JOIN permissions
WHERE roles.name IN ('Admin', 'Manager') AND permissions.code = 'ui.economic_feasibility';

-- Any role that can already view reports keeps its reporting menu intact.
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT DISTINCT rp.role_id, page.id
FROM role_permissions rp
JOIN permissions granted ON granted.id = rp.permission_id
JOIN permissions page ON page.code = 'ui.economic_feasibility'
WHERE granted.code = 'reports.view';
