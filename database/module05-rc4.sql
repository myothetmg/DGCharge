BEGIN;
GRANT INSERT ON station_tariffs,connector_tariffs TO dgcharge_app;
GRANT UPDATE(updated_at) ON connectors TO dgcharge_app;
COMMIT;
