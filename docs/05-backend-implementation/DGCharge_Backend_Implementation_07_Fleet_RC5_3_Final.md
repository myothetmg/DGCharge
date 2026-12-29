# DGCharge Module 06 — RC5.3 Atomic Import Commit

Status: development release candidate; verified live source, new unit tests and installer awaiting local execution.

## API
POST /api/v1/imports/preview and /imports/upload return normalized rows and signed preview_reference when ready. POST /api/v1/imports/commit requires type, rows, preview_reference, idempotency_key (16–100 ASCII letters/digits/underscore/hyphen), confirm=true, and fleet_id for scoped types. Both import.preview and import.commit plus type-specific permission required. Reference binds actor and normalized payload, expires after 15 minutes. Authorized matching replay returns stored result even after expiry; scope checked before replay. Response contains type, fleet_id, total, committed, record_ids.

## Transaction
One shared PostgreSQL transaction for rows, audit and commit receipt. Advisory transaction lock 632053 serializes imports; ordinary CRUD uses existing service controls. Migration creates dg_import_commits with actor/key primary key and grants SELECT/INSERT to dgcharge_app. Root and fleet manager receive import.commit. No dependency changes from RC5.2.1.

## Evidence (user-run isolated database)
49 existing regression tests passed; all five import types, injected mid-batch fleet rollback, permission revocation/restoration, cross-user and fleet scope, expiry HTTP 400, concurrency six assertions, revoked replay HTTP 403 and restored replay original ID passed. Reconciled pre-final-replay counts: fleets 10, drivers 8, vehicles 13, assignments 5 (4 active), commits 16, permissions 51; 20 imported records. Final replay returned original ID; post-replay counts not yet independently queried.

## Installation
Requires RC5.2.1 baseline, stopped main API, verified database backup. Installer stages source changes and runs build/tests; it does not execute SQL. Apply migration separately after tests pass. Preserve templates, environment and existing package lock. Seven new mocked service tests require local execution (expected total 56). No production readiness claim: Node 24 LTS, load testing, ordinary CRUD/import races and future charging/reservation interactions remain open.
