BEGIN;
ALTER TABLE public.dg_import_commits ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE, ADD COLUMN import_type varchar(50), ADD COLUMN fleet_id uuid, ADD COLUMN total_records integer;
UPDATE public.dg_import_commits SET import_type=result->>'type',fleet_id=(result->>'fleet_id')::uuid,total_records=(result->>'total')::integer;
ALTER TABLE public.dg_import_commits ALTER COLUMN import_type SET NOT NULL, ALTER COLUMN total_records SET NOT NULL,
ADD CHECK (import_type IN ('fleet-companies','individual-drivers','fleet-drivers','fleet-vehicles','vehicle-assignments')),
ADD CHECK (total_records BETWEEN 1 AND 1000), ADD CHECK ((fleet_id IS NULL) = (import_type IN ('fleet-companies','individual-drivers')));
CREATE INDEX dg_import_history_date ON public.dg_import_commits(created_at DESC,id DESC);
CREATE INDEX dg_import_history_fleet ON public.dg_import_commits(fleet_id,created_at DESC,id DESC);
CREATE TABLE public.dg_import_audit_links(batch_id uuid NOT NULL REFERENCES public.dg_import_commits(id) DEFERRABLE INITIALLY DEFERRED,audit_id uuid NOT NULL UNIQUE REFERENCES public.audit_logs(id),PRIMARY KEY(batch_id,audit_id));
GRANT SELECT,INSERT ON public.dg_import_audit_links TO dgcharge_app;
CREATE FUNCTION public.dg_capture_import_audit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE batch text;
BEGIN
 batch := current_setting('dgcharge.import_batch',true);
 IF batch IS NOT NULL AND batch <> '' THEN
 INSERT INTO public.dg_import_audit_links(batch_id,audit_id) VALUES(batch::uuid,NEW.id);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER dg_capture_import_audit AFTER INSERT ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION public.dg_capture_import_audit();
INSERT INTO public.permissions(permission_code,module_code,action_code,description) VALUES ('import.history.view','import','history_view','List import history'),('import.history.detail','import','history_detail','Read import details'),('import.history.audit','import','history_audit','Read import audit metadata') ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO public.role_permissions(role_id,permission_id) SELECT r.id,p.id FROM public.roles r CROSS JOIN public.permissions p WHERE r.role_code IN ('root_admin','fleet_manager') AND p.permission_code IN ('import.history.view','import.history.detail','import.history.audit') ON CONFLICT DO NOTHING;
COMMIT;
