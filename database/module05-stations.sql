BEGIN;
INSERT INTO permissions(permission_code,module_code,action_code) SELECT code,split_part(code,'.',1),split_part(code,'.',2) FROM unnest(ARRAY['station.view','station.create','charger.view','charger.create','evse.view','evse.create','connector.view','connector.create','tariff.view','tariff.create']) t(code) ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.role_code='root_admin' ON CONFLICT DO NOTHING;
GRANT SELECT ON stations,station_partners,chargers,evses,connectors,tariffs TO dgcharge_app;
GRANT INSERT ON stations,chargers,evses,connectors,tariffs TO dgcharge_app;
COMMIT;
