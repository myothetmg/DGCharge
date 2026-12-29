BEGIN;
GRANT UPDATE(manual_status,updated_at) ON chargers TO dgcharge_app;
GRANT UPDATE(evse_number,updated_at) ON evses TO dgcharge_app;
GRANT UPDATE(max_power_kw,updated_at) ON connectors TO dgcharge_app;
COMMIT;
