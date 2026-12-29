# DGCharge — Fleet, Driver & Vehicle Management RC4 / RC4.1

Status: accepted development baseline (2026-12-24). Production readiness is not certified.

## Scope
Individual drivers may register multiple personal vehicles. Fleet vehicles belong to a fleet and may have one active driver assignment per vehicle; a driver may have multiple assigned vehicles. Root administrators have global access; fleet managers are limited to assigned fleets; individual drivers see their own vehicles; fleet drivers see currently assigned vehicles in their active fleet membership. Ownership and plate changes are not supported. Plate normalization uses NFC, uppercase and whitespace removal, preserving hyphens. Brand and model are optional. New vehicles are active. Assignment changes are immediate and preserve history. Active charging sessions and reservations are checked before assignment changes.

## API (prefix /api/v1)
| Method | Path |
|---|---|
| GET | /vehicles |
| GET, PATCH | /vehicles/:id |
| POST | /fleets/:fleet/vehicles |
| GET, POST | /drivers/me/vehicles |
| PATCH | /drivers/me/vehicles/:id |
| GET, POST | /fleet-drivers/:id/vehicles |
| DELETE | /fleet-drivers/:id/vehicles/:vehicle |
| GET | /vehicles/:id/assignment-history |

Permissions: vehicle.view, vehicle.create, vehicle.update, fleet.vehicle.create, fleet.vehicle.assign. RC4.1 allows dedicated individual_driver and fleet_driver roles on GET /drivers/me/vehicles; staff and mixed roles are denied. Personal POST/PATCH remain individual-only. List pagination defaults to page 1, limit 20, maximum 100; response data includes items, page, limit, total, total_pages.

## Database
Tables: vehicles, vehicle_driver_assignments. RC4 adds dg_m06_vehicle_owner and dg_m06_assignment_state checks, dg_m06_vehicle_plate_ci normalized unique index, and dg_m06_active_vehicle_driver partial unique index. RC4.1 requires no database migration. Assignment end sets is_active=false and effective_to; reassignment inserts a new record. Mutations record audit events transactionally.

## Actual acceptance evidence
- Build successful; automated tests 36 passed, 0 failed.
- Backend and database health passed.
- Root and both fleet managers authenticated; visible vehicle counts 6, 2, 1.
- Four drivers authenticated; unified vehicle list counts 2, 1, 2, 1 with expected plates.
- Six security regression checks passed: staff self-list denied, fleet driver personal registration/mutation denied, cross-fleet access denied, unauthenticated access denied.
- Assignment end, immediate access removal, repeated removal rejection, reassignment, history and restored distribution passed.
- Cross-fleet history denied; search DG-FLT returned total 3, page 1, limit 2, total_pages 2.

| Database count | Actual |
|---|---:|
| Vehicles | 6 |
| Individual vehicles | 3 |
| Fleet vehicles | 3 |
| Active assignments | 3 |
| Ended assignments | 1 |
| vehicles.create audit | 6 |
| vehicles.update audit | 1 |
| vehicle_assignments.create audit | 4 |
| vehicle_assignments.end audit | 1 |

## Release and recovery
Install RC4 before RC4.1. RC4.1 replaces vehicles.ts and adds regression tests/documentation. Source backup: backups/module06-rc4_1-20261223-235840. Build with npm.cmd run build and test with npm.cmd test. RC4.1 does not require database reset or migration. Test account password recovery was performed using development OTP only; no production SMS provider is certified. PowerShell helper functions and temporary passwords are session-local.

## Outstanding production checks
Concurrent assignment, active charging/reservation integration and coordinated locking, backup restore, production SMS, and broader production security testing remain outstanding. Vehicle lifecycle/deletion/ownership transfer and battery/connector metadata are deferred. Audit counts were verified; this does not certify every audit payload. Next release: RC5 Excel bulk import.
