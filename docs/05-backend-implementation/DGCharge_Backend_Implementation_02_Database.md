# DGCharge Module 01 — draft schema

Generated from the seven original database dictionaries: 153 tables, 243 explicit foreign keys. This is a review build, NOT the complete production schema.

Run only on the new empty dgcharge database. SQL is transactional; existing tables cause failure rather than being overwritten.

Limitations: not executed against PostgreSQL 18; composite uniqueness, conditional constraints, state checks, ledger immutability, triggers, seeds, cross-module reconciliation and business rules remain unimplemented. Explicit required/unique descriptions were interpreted mechanically and need review. NUMERIC(14,2) and NUMERIC(16,2) mapped to BIGINT per MMK decision; review each mapping. Unresolved FK descriptions: [('payment_gateway_logs', 'gateway_transaction_id', 'Optional FK to gateway transaction')]. Do not use for real charging or payments.
