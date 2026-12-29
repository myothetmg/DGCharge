BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS dg_rc7_ocpp_identity ON ocpp_chargers(identity);
CREATE UNIQUE INDEX IF NOT EXISTS dg_rc7_ocpp_charger ON ocpp_chargers(charger_id);
CREATE UNIQUE INDEX IF NOT EXISTS dg_rc7_protocol_code ON ocpp_protocol_versions(protocol_code);
INSERT INTO ocpp_protocol_versions(protocol_code,protocol_name,is_enabled) VALUES ('1.6J','OCPP 1.6 JSON',true),('2.0.1','OCPP 2.0.1',true) ON CONFLICT (protocol_code) DO NOTHING;
GRANT SELECT,INSERT ON ocpp_chargers TO dgcharge_app;
GRANT SELECT ON ocpp_protocol_versions TO dgcharge_app;
COMMIT;
