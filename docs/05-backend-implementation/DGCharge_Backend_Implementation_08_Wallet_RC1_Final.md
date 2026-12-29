# DGCharge Module 07 RC1 — Wallet Account Foundation (Final development baseline)

Baseline: Module 06 RC5.4, 61 existing tests. This patch adds six routes and seven unit tests. No dependency changes. Verified by user-provided Windows/PostgreSQL isolated test transcripts. Main deployment pending.

## Database
Reuse wallets and wallet_accounts. Migration requires both tables empty; otherwise abort and review. One wallet per driver or fleet, one MAIN account, MMK, zero default balances. Storage types personal/fleet follow database design; API returns DRIVER_PERSONAL/FLEET_COMPANY. Existing BIGINT balances returned as decimal strings to avoid JavaScript precision loss (API example previously used numbers). Existing ledger remains untouched. Column grants exclude monetary writes. No automatic provisioning, closure, credit/debit, or hold endpoints.

## API (prefix /api/v1)
- POST /wallets — root, wallet.create; body {"wallet_type":"personal","owner_id":"UUID"} or fleet. Active owner required. Duplicate 409. Atomic wallet/account/audit creation.
- GET /wallets/me — driver, wallet.view.own; array of own wallets.
- GET /fleets/:fleetId/wallet — assigned fleet manager or root, fleet.wallet.view; absent or out-of-scope 404.
- GET /wallets/:id and /wallets/:id/balance — root, wallet.view.
- PATCH /wallets/:id/status — root, wallet.status.update; body {"status":"frozen"} or active. Atomic status and audit. Closed wallets cannot reopen.

Finance scope and delegated administrator access deferred until explicit scoped authorization is implemented. Operations and attendants receive no wallet grants. Existing inactive fleets cannot provision until activated; use isolated fixtures for testing. No automatic owner lifecycle synchronization; concurrent owner status changes need further testing. No live money or payment gateway integration.

## Verification evidence (2026-12-24)
- Isolated database dgcharge_rc71_test, API port 3100; main deployment pending.
- Build and automated tests: 68/68 passed (61 baseline + 7 wallet tests).
- Migration passed; five permissions and seven role grants intended by SQL. Wallet/account creation, negative tests, freeze/unfreeze, driver own-wallet and fleet scope verified.
- Balance and RBAC: 22/22 checks. Concurrent creation: one HTTP 201, one 409; nine database assertions passed. Exact transaction overlap not instrumented.
- Same-token fleet assignment revoke/restore: 200 -> 404 -> 200, nine database assertions passed. Direct isolated SQL used, not assignment management API.
- Fault injection: HTTP 500, ten rollback assertions passed, temporary trigger/function removed; original audit triggers preserved. Retry 201, duplicate 409, thirteen final assertions passed. Generic 500 log observed; original forced database exception text not verified. Accepted for development baseline only.
- Financial privilege checks: 17/17 SQL statements denied with 42501 under SET LOCAL ROLE dgcharge_app; nine integrity assertions passed. Table-level TRUNCATE denied by privilege inspection. No actual money movement tested.
- Final isolated counts: five wallets (four personal, one company), five MAIN accounts, five creation audits, two status audits, zero balances, zero ledger/hold/hold transaction/payment rows.

## Installation
Stop main API and other writers. Back up main database with pg_dump and check pg_restore --list; retain backup and source backup. Run scripts/install-module07-rc1.ps1 with -Project. It checks package and six baseline hashes, refuses unexpected existing new source files, copies only source/test/SQL/docs, builds and tests, and restores source on failure. SQL is deliberately separate: apply database/module07-rc1.sql once as postgres to dgcharge with ON_ERROR_STOP. Migration requires empty wallets/accounts. Do not start API if migration fails; restore source from installer backup or resolve failure first. Do not rerun installer or migration blindly. Verify main health, schema, permissions and read-only API smoke tests. Do not copy isolated fixture records into main. Installer itself has not been executed in Windows in this packaging session.

## Outstanding items
Owner activation/deactivation race, automatic provisioning and owner lifecycle synchronization, database-level wallet/account existence and status consistency, delegated admin and finance scope, full RBAC grant recheck, broader effective role/function privilege audit, live SMS, Node 24 LTS alignment, ledger posting/holds/payments/refunds and production hardening. Balance strings differ from earlier numeric API examples. No production readiness claim. RC2 must implement controlled atomic ledger posting before any monetary writes.
