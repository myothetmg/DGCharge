BEGIN;
-- Fail closed if any inbound FK permits implicit child modification or deferred checks.
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_constraint WHERE contype='f' AND confrelid IN ('public.stations'::regclass,'public.chargers'::regclass,'public.evses'::regclass,'public.connectors'::regclass,'public.tariffs'::regclass) AND (confdeltype NOT IN ('a','r') OR condeferrable OR NOT convalidated)) THEN
 RAISE EXCEPTION 'Unsafe inbound inventory foreign key; inspect before migration'; END IF;
END $$;
GRANT DELETE ON stations,chargers,evses,connectors,tariffs TO dgcharge_app;
GRANT UPDATE(id) ON station_tariffs,connector_tariffs TO dgcharge_app;
INSERT INTO permissions(permission_code,module_code,action_code,description)
SELECT x||'.delete',x,'delete','Controlled inventory hard delete' FROM unnest(ARRAY['station','charger','evse','connector','tariff']) x ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.role_code='root_admin' AND p.permission_code IN ('station.delete','charger.delete','evse.delete','connector.delete','tariff.delete') ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;
