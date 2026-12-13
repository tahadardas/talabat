-- Expose the immutable deletion audit view without creating a second source of truth.
INSERT OR IGNORE INTO permissions (id, code, description, created_at) VALUES
  (lower(hex(randomblob(16))), 'ui.deletion_log', 'إظهار واجهة سجل المحذوفات', datetime('now')),
  (lower(hex(randomblob(16))), 'audit.deletions.view', 'عرض سجل المحذوفات وأسباب الحذف', datetime('now'));

-- Existing administrators receive the new page and its data permission.
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles CROSS JOIN permissions
WHERE roles.name = 'Admin'
  AND permissions.code IN ('ui.deletion_log', 'audit.deletions.view');
