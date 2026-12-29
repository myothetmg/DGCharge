BEGIN;
GRANT SELECT,INSERT ON station_addresses,station_photos TO dgcharge_app;
GRANT UPDATE(location,updated_by,updated_at) ON stations TO dgcharge_app;
GRANT UPDATE(serial_number) ON chargers TO dgcharge_app;
COMMIT;
