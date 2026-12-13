-- Expose the dedicated delegate production and optional commission report.
INSERT OR IGNORE INTO permissions (id, code, description, created_at)
VALUES (lower(hex(randomblob(16))), 'ui.delegate_report', 'إظهار تقرير المندوبين والعمولات', datetime('now'));

-- Admin always sees every production report.
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles CROSS JOIN permissions
WHERE roles.name = 'Admin' AND permissions.code = 'ui.delegate_report';

-- Preserve the visibility expectations of roles that already see the
-- accountant production report without widening access to unrelated roles.
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT existing.role_id, delegate_ui.id
FROM role_permissions existing
JOIN permissions accountant_ui ON accountant_ui.id = existing.permission_id
JOIN permissions delegate_ui ON delegate_ui.code = 'ui.delegate_report'
WHERE accountant_ui.code = 'ui.accountant_report';
