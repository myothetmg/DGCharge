BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS dg_m06_active_fleet_assignment ON user_fleet_assignments(user_id,fleet_id) WHERE revoked_at IS NULL;
GRANT SELECT,INSERT ON user_fleet_assignments TO dgcharge_app;
GRANT UPDATE(revoked_at) ON user_fleet_assignments TO dgcharge_app;
INSERT INTO roles(role_code,role_name,is_system_role,status) VALUES('fleet_manager','Fleet Manager',true,'active') ON CONFLICT(role_code) DO NOTHING;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM roles WHERE role_code='fleet_manager' AND is_system_role=true AND status='active') THEN RAISE EXCEPTION 'Invalid existing fleet_manager role'; END IF; END $$;
INSERT INTO permissions(permission_code,module_code,action_code,description) VALUES('fleet.manager_manage','fleet','manager_manage','Manage fleet manager assignments') ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE (r.role_code='root_admin' AND p.permission_code='fleet.manager_manage') OR (r.role_code='fleet_manager' AND p.permission_code='fleet.view') ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;
