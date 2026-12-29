BEGIN;
INSERT INTO permissions(permission_code,module_code,action_code)
SELECT code,split_part(code,'.',1),split_part(code,'.',2) FROM unnest(ARRAY['user.view','user.create','user.update','user.activate','user.deactivate','user.suspend','user.reactivate','user.delete','user.assign_role','user.view_audit','role.view','role.manage','permission.view','permission.manage']) AS t(code) ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.role_code='root_admin' ON CONFLICT DO NOTHING;
GRANT SELECT ON users,user_profiles,roles,permissions,user_roles,role_permissions,user_sessions,audit_logs,user_status_history TO dgcharge_app;
GRANT INSERT,UPDATE ON users,user_profiles,roles,user_sessions TO dgcharge_app;
GRANT INSERT,DELETE ON user_roles,role_permissions TO dgcharge_app;
GRANT DELETE ON roles TO dgcharge_app;
GRANT INSERT ON audit_logs,user_status_history TO dgcharge_app;
COMMIT;
