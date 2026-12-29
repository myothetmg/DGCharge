# DGCharge — Payment Simulator Security & Regression Report

- **Document ID:** STEP 26.6-D.9.5
- **Date:** 2026-12-25
- **Language:** English (project default)
- **Status:** Database verification passed; production release approval pending
- **Evidence:** User-provided PostgreSQL and PowerShell execution logs and project verification history
- **Database:** `dgcharge_rc47_test`, PostgreSQL 18

## 1. Executive summary

All 251 tracked assertions in STEP 26.6-D.9.4 passed. The original test database retained its financial baseline, and all six financial table fingerprints matched the F.4 baseline after cleanup. Both temporary database clones were removed. This is a scoped database verification sign-off, not production release authorization or an independent security audit.

## 2. Security architecture

The application role `dgcharge_app` invokes `public.dg_simulate_payment(uuid,uuid,bigint,text,text,uuid,bigint,text)`. The function is SECURITY DEFINER, owned by the non-login `dgcharge_payment_owner`, with `search_path=pg_catalog, pg_temp` and `dgcharge.import_batch=`. Its first guard rejects databases other than `dgcharge_rc47_test` with SQLSTATE 42501 and message `Test only`.

The function validates request parameters, verifies HMAC-SHA256 proof and session ownership/expiry/revocation, checks active root administrator membership and simulator permission (including deny overrides), and obtains a transaction advisory lock keyed by the request key. Identical requests return the existing result; conflicting payloads return SQLSTATE 23505. Successful outcomes credit the wallet through the controlled ledger function. Failed, timeout and cancelled outcomes do not credit the wallet. Payment, simulator, ledger, status history and audit changes are transactionally coupled.

The private verifier is SECURITY INVOKER, owned by postgres. Proof expiry is limited to the verifier's 60-second acceptance window. The signing key is stored in `dg_financial_private.signing_key`; its structure was checked for a singleton key of at least 32 bytes. No key material is included in this report.

| Principal | Simulator execute | Private verifier execute | Private schema usage |
|---|---|---|---|
| dgcharge_app | Yes | No | No |
| dgcharge_payment_owner | Yes | Yes | Yes |
| dgcharge_ledger_owner | No | No | No |
| evadmin | No | No | No |
| PUBLIC | No | No | Restricted by observed schema ACL |

The application role has no superuser, createdb, createrole, replication or bypass-RLS attributes. Both financial owner roles are non-login. The final role membership report returned zero rows for the four inspected roles.

## 3. Verification register

| Checkpoint | Scope | Passed |
|---|---|---:|
| A | Structural regression | 8 |
| B.2 | Authentication boundary | 8 |
| B.3 | Signed session lifecycle | 10 |
| C | Replay and idempotency | 10 |
| D.1 | Transaction atomicity | 10 |
| D.2-B.1 | Advisory locking | 5 |
| D.2-B.2-B | Clone guard patch verification | 6 |
| D.2-B.2-C | Concurrent replay and recovery verification | 10 |
| D.2-B.3-A | Controller compatibility | 3 |
| D.2-B.3-B | Concurrent amount conflict | 10 |
| E.1 | Original database preservation | 12 |
| E.2 | Financial cross-reference regression | 24 |
| F.1 | Production protection preflight | 10 |
| F.2 | Isolation database creation | 8 |
| F.3 | Production guard runtime denial | 12 |
| F.4 | Independent financial verification | 42 |
| F.5 | Deployment security verification | 15 |
| G.1 | Cleanup preflight and lockdown | 10 |
| G.2 | Temporary database removal | 12 |
| G.3 | Final original database verification | 20 |
| **Subtotal D.9.4** | **Tracked assertions** | **243** |

The project running total reported 251/251, including an additional 8 assertions in the authentication/structural sequence. The checkpoint register above is reconstructed from available project history; the eight-assertion difference is not independently attributable from that history. The earlier D.9.3 simulator audit security test separately reported 6/6 PASS and must not be silently added to the running total. Reconcile the original test register before treating 251 as an independently audited count.

## 4. Runtime evidence

- Signed requests from an authorized root user passed in the allowed test database; invalid signatures, expired proofs, expired/revoked sessions, mismatched session ownership and unauthorized users were rejected.
- A forced audit insertion failure rolled back the payment, simulator run, ledger, history and wallet changes; retry produced one credit.
- Concurrent identical requests returned the same run and payment IDs, with one original execution and one replay. Actual blocking was observed.
- The initial PowerShell controller reported a process failure despite successful database responses. Independent recovery verified the committed records and single credit. The controller was replaced with a .NET process implementation and passed its compatibility test. Recovery assertions are not counted twice.
- Concurrent requests with the same key and different amounts produced one successful credit of 1,000 MMK and one SQLSTATE 23505 conflict.
- In the isolation clone, all four valid signed outcomes were denied with `42501: Test only`; invalid input and invalid signature also reached the database guard first. No financial side effects were detected.

## 5. Final financial baseline

| Entity | Original | Concurrency clone before removal | Isolation clone before removal |
|---|---:|---:|---:|
| Payments | 9 | 11 | 9 |
| Simulator runs | 5 | 7 | 5 |
| Wallet transactions | 6 | 8 | 6 |
| Payment status history | 13 | 15 | 13 |
| Audit logs | 150 | 154 | 150 |
| Available balance (MMK) | 125000 | 127000 | 125000 |
| Held balance (MMK) | 0 | 0 | 0 |
| Ledger balance (MMK) | 125000 | 127000 | 125000 |
| Last posting sequence | 6 | 8 | 6 |

Original wallet ID: `70ea2f58-d7f4-416b-8839-ad57ff77a479`.

| Outcome | Runs | Amount (MMK) | Wallet credit (MMK) |
|---|---:|---:|---:|
| Success | 2 | 25000 | 25000 |
| Failed | 1 | 10000 | 0 |
| Timeout | 1 | 10000 | 0 |
| Cancelled | 1 | 10000 | 0 |
| Total | 5 | 55000 | 25000 |

The outcome credit total is a simulator outcome summary, not the total wallet balance. Historical ledger reconciliation reported 125000 MMK in credits and zero debits for the original test wallet.

## 6. Final SHA-256 fingerprints

All six hashes matched the F.4 baseline in G.3. F.4 also established equality between the original and isolation clone. Hashes use UTF-8 JSONB row serialization joined by newline, ordered by ID except payment status history, which is ordered by JSONB text with C collation. Timestamp serialization uses UTC.

| Table | SHA-256 |
|---|---|
| payments | `2527f1fc8f5e3ffe3a0621b1ba3c83f85a12d1cbcaf50d636bef54dbac7e7b87` |
| dg_simulator_runs | `6618ac5b253bcb20554926d32882be4f0f282a4f3571919ed52df23297f500d1` |
| wallet_transactions | `adcce8e8c269b9d53fadff91840ad755551b2df98faea2726a8007ef23d09d99` |
| wallet_accounts | `761ce93805f7c61fbfce4e130d451168cbf649b86e3aecb9f54c2d1ea82ec75e` |
| payment_status_history | `d14a89fbf3a4e4c62a2bff3cc9af3491722546c626a70d9ad648015285028e8e` |
| audit_logs | `063f79edc2c6f487954beeedc1ca5c324f9c9720208318d47f177e3b95167438` |

These fingerprints cover six tables, not the entire database, and establish preservation relative to F.4 rather than a pre-project backup.

## 7. Cleanup evidence

- `dgcharge_rc47_concurrency_test`: removed.
- `dgcharge_rc47_isolation_test`: removed.
- Both clones were locked down before removal; no force termination was used.
- Estimated storage recovery: 51 MB; remaining temporary clones: zero.
- Remaining non-template databases: 16.
- `dgcharge` and `dgcharge_rc47_test` remained available in the database inventory. The production database contents were not inspected.
- G.3 completed in a read-only transaction and rolled back; no unexpected connections or advisory locks were found.

## 8. Production release gates — pending

- [ ] Exclude simulator routes, simulator payment method and simulator execution grants from production deployment; verify the actual deployed configuration.
- [ ] Use separate production credentials and signing keys; provision and rotate through approved secret management. Do not reuse cloned test keys.
- [ ] Review application signing architecture, API authorization, session management, rate limits and log redaction.
- [ ] Run existing non-simulator payment runtime regression, including failure, retry and reconciliation paths. Historical cross-reference checks are not a substitute.
- [ ] Complete KPay and MPU integration tests, including provider verification and duplicate callback handling, as applicable.
- [ ] Test cash, fleet and split payment workflows and manual refund approval where applicable.
- [ ] Validate production migrations, backups, restore procedures, monitoring and rollback plan.
- [ ] Review and securely remove any residual local concurrency controller SQL/log files after retaining approved sanitized evidence.
- [ ] Reconcile the cumulative assertion register and retain raw execution evidence.
- [ ] Obtain release approval from authorized engineering and finance/security stakeholders.

## 9. Known limitations

The test environment used a limited fixture population, including one eligible personal wallet. Concurrent amount conflict was tested; concurrent outcome conflict was not separately exercised (sequential outcome conflict was tested). No live provider, production API or actual production deployment was tested. Database guard denial was demonstrated on a clone with the original guard preserved, not on the live database. Key length does not establish entropy or rotation quality. The report is based on supplied logs, not direct access to the user's database. Local temporary files may remain. No claim of full application production readiness is made.

## 10. Sign-off

| Item | Status |
|---|---|
| D.9.4 database verification | PASS — reported 251/251 |
| G.3 final verification | PASS — 20/20 |
| Financial fingerprint preservation | PASS — 6/6 |
| Temporary database cleanup | COMPLETE |
| D.9.5 documentation | Prepared |
| Production release | NOT APPROVED / pending release gates |

Engineering reviewer: ____________________

Finance/security reviewer: ____________________

Approval date: ____________________
