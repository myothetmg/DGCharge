BEGIN;
GRANT UPDATE(status,updated_by,updated_at) ON stations TO dgcharge_app;
GRANT UPDATE(status,updated_at) ON tariffs TO dgcharge_app;
GRANT SELECT ON charging_sessions,reservations,station_tariffs,connector_tariffs TO dgcharge_app;
COMMIT;
