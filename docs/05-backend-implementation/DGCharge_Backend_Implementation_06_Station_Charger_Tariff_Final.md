# DGCharge Module 05 — Final consolidation

Date: 2026-12-23. Accepted development baseline: RC9 including RC8 Hotfix 01. Not production certification.

## Release history
| Release | Scope |
|---|---|
| RC1 | Inventory create/list/detail |
| RC2 | OCPP 2.0.1 mapping, metadata updates, nearby search |
| RC3 | Station and tariff lifecycle |
| RC4 | Effective-dated tariff assignments |
| RC5 | Addresses, photo metadata, location, serial numbers |
| RC6 | Hardware configuration |
| RC7 | OCPP identity registration |
| RC8 | Address/photo edit/delete, future tariff cancellation, exclusion constraints |
| Hotfix 01 | UPDATE(id) on station_tariffs and connector_tariffs for row locks |
| RC9 | Controlled hard delete and six mock tests |

## API contract
Base `/api/v1`; bearer authentication, permission guard, root-only inventory controllers. Standard response envelope. Pagination currently inside data. Inventory resources: stations, chargers, evses, connectors, tariffs. Each supports GET collection, GET /:id, POST collection, DELETE /:id. Stations, chargers and tariffs support PATCH /:id. Stations and tariffs support PATCH /:id/status. Stations support GET /nearby, PATCH /:id/location, GET/POST /:id/addresses and /:id/photos, PATCH/DELETE /:id/addresses/:item and /:id/photos/:item. Stations and connectors support GET/POST /:id/tariffs and DELETE /:id/tariffs/:item. Chargers, EVSEs and connectors support PATCH /:id/hardware. Chargers support GET/POST /:id/ocpp-identity.

## Integrity and authorization
Inactive station/tariff and disabled charger required for master deletion; EVSE/connector parent must be disabled. Confirmation true required. Inbound FK policy rejects cascading, deferred or unvalidated references at RC9 migration. Delete and audit are atomic. OCPP identity unique; one primary photo per station; tariff intervals half-open and nonoverlapping via btree_gist. Future assignments only may be cancelled. Root permissions: station.view/create/update/delete; charger.view/create/update/delete; evse.view/create/delete; connector.view/create/delete; tariff.view/create/update/delete. Hardware edits reuse create permissions for EVSE/connector. RC8 hotfix grants UPDATE(id) on both assignment tables; RC9 repeats these grants. Apply migrations in release order; do not rerun RC8 constraints blindly.

## Acceptance evidence
User Windows logs: RC9 build passed, 9/9 automated tests, 81 total application routes, 37 total RBAC permissions. RC9 migration committed. Backup dgcharge-before-rc9-20261223-214720.backup (491778 bytes). RC9 live checks: confirmation 400; active station, enabled charger, parent status, station/charger dependencies and active tariff 409; six temporary resources deleted and subsequent GET 404; six audit rows with old_values present and new_values SQL NULL. Inventory counts preserved: stations 1, addresses 1, photos 2 (primary 1), chargers 2, EVSEs 2, connectors 4, OCPP identities 2, tariffs 1, station assignments 1, connector assignments 1. RC8 cancellation initially HTTP 500; row-lock permission error reproduced and hotfix verified for both tables and APIs.

## Outstanding
Live non-root deletion, OCPP registry and charging/financial history dependency tests, concurrent transactions, direct constraint rejection, historical cancellation, backup restore, non-FK reference review, column grant hardening, actual charger communication and dynamic power sharing, delegated scopes, image upload, tariff resolution and exact billing snapshot precision remain pending. Counts are not proof of all row contents. Audit presence is not a new immutability test. Preserve historical records and coordinate locks with later modules.
