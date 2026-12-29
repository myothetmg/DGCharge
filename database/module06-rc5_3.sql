BEGIN;
CREATE TABLE IF NOT EXISTS public.dg_import_commits(actor_id uuid NOT NULL REFERENCES public.users(id),idempotency_key varchar(100) NOT NULL,request_hash char(64) NOT NULL,result jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(actor_id,idempotency_key));
GRANT SELECT,INSERT ON public.dg_import_commits TO dgcharge_app;
INSERT INTO permissions(permission_code,module_code,action_code,description) VALUES('import.commit','import','commit','Commit validated import') ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.role_code IN ('root_admin','fleet_manager') AND p.permission_code='import.commit' ON CONFLICT DO NOTHING;
COMMIT;
