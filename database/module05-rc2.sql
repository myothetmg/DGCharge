BEGIN;
INSERT INTO permissions(permission_code,module_code,action_code) SELECT code,split_part(code,'.',1),split_part(code,'.',2) FROM unnest(ARRAY['station.update','tariff.update']) t(code) ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.role_code='root_admin' ON CONFLICT DO NOTHING;
GRANT UPDATE(updated_at) ON stations,chargers,evses TO dgcharge_app;
GRANT UPDATE(station_name,description) ON stations TO dgcharge_app;
GRANT UPDATE(charger_name,vendor,model) ON chargers TO dgcharge_app;
GRANT UPDATE(tariff_name,description,updated_at) ON tariffs TO dgcharge_app;
GRANT SELECT,INSERT ON evse_connector_mappings TO dgcharge_app;
COMMIT;
