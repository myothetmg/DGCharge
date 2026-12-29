# DGCharge Module 07 RC2 — Wallet Ledger

Final development release: consolidated migration verified on a fresh RC1 restore on 24 December 2026. Main deployment pending. Existing incremental implementation passed 87 automated tests, 18 live API checks, 13 runtime checks, 26 BIGINT boundary checks, 13 audit security checks, 13 database security checks, 36 route probes and 12 final database checks. Counts overlap.

## Implementation
Internal LedgerService.post uses atomic PostgreSQL posting, exact integer MMK strings, row locks, advisory idempotency locks, per-account posting sequence and audit records. No public credit/debit route. History GET /api/v1/wallets/:id/transactions is root-only with numeric sequence descending, UTC timestamps and standard pagination metadata. Holds are not supported until RC3.

## Deployment
Fresh isolated RC1 installation and restore have passed. Main installation requires the explicit -AllowMain switch after backup and stopping the main API. Back up source and database. Stop the target API. Run source installer, then apply database/module07-rc2.sql as postgres using psql -X -v ON_ERROR_STOP=1 -f. Do not apply to the existing incremental RC2 test database. Restart the target API and repeat runtime and security checks. Main deployment requires separate approval. Migration is one-time, not rerunnable.

## Limitations
Shared application database role can invoke the posting function with an active actor ID; business reference and actor authorization remain future payment integration work. No live gateway, holds or refunds workflow. Node 24 LTS compatibility remains unverified. Existing role is cluster-wide and must have no memberships. No test data or historical sequence backfill is included. Source installer does not apply SQL or stop processes.

## Clean release acceptance evidence
User-reported Windows/PostgreSQL execution: package manifest 9/9; clean installation 10/10, baseline 13/13, installed hashes 6/6, automated tests 87/87, npm audit 0 reported vulnerabilities; restore 8/8 and baseline 14/14; migration 6/6 and post-migration 13/13; financial runtime 22/22 with complete rollback; API smoke 8/8; authenticated API 16/16. The clean database retains one zero-balance test wallet and creation audit, no ledger entries. Main remained RC1 with zero wallets and ledger entries. Previous RC2 test ledger retained 10 entries. Fleet-wallet 404 responses alone do not prove scope isolation. Fresh cluster role creation, Node 24 compatibility, and main installer opt-in remain untested.
