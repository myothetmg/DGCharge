BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS dg_m06_fleet_code_ci ON public.fleets (upper(fleet_code));
GRANT SELECT, INSERT ON public.fleets TO dgcharge_app;
GRANT UPDATE(company_name,company_phone,company_email,company_address,notes,updated_by,updated_at) ON public.fleets TO dgcharge_app;
INSERT INTO permissions(permission_code,module_code,action_code,description)
SELECT 'fleet.'||x,'fleet',x,'Fleet company '||x FROM unnest(ARRAY['view','create','update']) x ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.role_code='root_admin' AND p.permission_code IN ('fleet.view','fleet.create','fleet.update') ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;
