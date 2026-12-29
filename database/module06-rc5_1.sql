BEGIN;
INSERT INTO permissions(permission_code,module_code,action_code) VALUES('import.preview','import','preview') ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.role_code IN ('root_admin','fleet_manager') AND p.permission_code='import.preview' ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;
