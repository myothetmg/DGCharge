# DGCharge Database Baseline

Version: 1.0
Baseline date: 2026-12-26

## Consolidated Database

- Engine: PostgreSQL 18
- Database: dgcharge
- Host: 127.0.0.1
- Port: 5432
- System identifier: 7721773128836526484

## Last Verified Structural Baseline

| Object | Count |
|---|---:|
| Public tables | 160 |
| Columns | 1456 |
| Functions | 1099 |
| Constraints | 812 |
| Indexes | 505 |

These are historical Stage 04 verification counts.
They are not a new live schema inspection.

## Functional Domains

- Identity and access management
- Authentication and session management
- Individual drivers
- Fleet companies and fleet drivers
- Vehicles and vehicle assignments
- Stations and station ownership
- Chargers, EVSEs and connectors
- Tariffs
- Charging sessions and reservations
- Wallets and wallet accounts
- Wallet ledger transactions
- Wallet holds
- Payments and cash settlement
- Refunds
- Partner revenue sharing
- Audit records
- Bulk imports
- OCPP infrastructure

Database presence does not imply completed API implementation.

## Financial Integrity Rules

- Store monetary values using integer MMK amounts.
- Prevent unauthorized direct financial writes.
- Maintain atomic ledger and balance updates.
- Prevent duplicate financial operations.
- Enforce available balance checks.
- Preserve financial audit records.
- Use transactional locking for concurrent operations.
- Preserve idempotency and replay protection.

## Migration Policy

Existing database SQL files and historical migration
candidates must be preserved.

Do not execute historical SQL scripts against the consolidated
database without reviewing their applicability.

A reproducible canonical migration chain remains outstanding.

## Database Isolation

The following databases must not be removed as part of
DGCharge cleanup:

- dgcharge
- evcharging
- postgres
- template0
- template1

Fourteen obsolete test and restore databases were removed
during Stage 05.01 after archive verification.
