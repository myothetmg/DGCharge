# Module 05 RC2 — incremental inventory release

Requires installed RC1. Root-only APIs. Install, build, run existing tests, apply database/module05-rc2.sql as postgres, restart. No data deletion.

## Changes
- POST /connectors accepts evse_id and evse_connector_number for OCPP 2.0.1. connector_number remains charger-wide unique; ocpp_connector_id is null for 2.0.1. Mapping and connector insert are atomic. EVSE must belong to charger. OCPP 1.6J behavior retained.
- PATCH /stations/:id: station_name, description. PATCH /chargers/:id: charger_name, vendor, model. PATCH /tariffs/:id: tariff_name, description. Audit old/new values. Price and topology immutable in this release.
- GET /stations/nearby?latitude=16.8661&longitude=96.1951&radius_km=10: active stations only, max 100 results, distance_m. Existing inactive test station will not appear.
- Migration persists RC1 lock privileges and adds scoped update privileges and two permissions.

## Verification
Build and existing regression tests, then create two mapped connectors on existing 2.0.1 charger using distinct charger-wide connector_number and local evse_connector_number=1. Check list mapping fields; test wrong charger EVSE and duplicate mapping rejection; verify PATCH and audit. No live database or Nest build executed during packaging.

## Deferred
Activation, address/photo, OCPP registration, tariff assignment/effective dates, price changes, EVSE/connector updates, hard delete, delegated scope, public search, automated module tests and live protocol testing. No production readiness claim.
