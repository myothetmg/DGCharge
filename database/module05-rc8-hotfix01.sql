-- DGCharge Module 05 RC8 Hotfix 01
-- Purpose: Tariff assignment row-lock permissions

BEGIN;

GRANT UPDATE (id)
ON TABLE public.station_tariffs
TO dgcharge_app;

GRANT UPDATE (id)
ON TABLE public.connector_tariffs
TO dgcharge_app;

COMMIT;
