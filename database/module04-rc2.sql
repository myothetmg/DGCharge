BEGIN;
UPDATE roles SET role_name='Administrator',updated_at=now() WHERE role_code='admin' AND role_name='Root Administrator';
INSERT INTO permissions(permission_code,module_code,action_code) VALUES ('user.password_reset','user','password_reset'),('user.sessions_manage','user','sessions_manage') ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.role_code='root_admin' ON CONFLICT DO NOTHING;
GRANT SELECT,INSERT,DELETE ON user_permission_overrides TO dgcharge_app;
COMMIT;
