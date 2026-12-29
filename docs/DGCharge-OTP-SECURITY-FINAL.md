# DGCharge — OTP Security Final Report

- Date: 2026-12-25
- Checkpoint: `BATCH02-OTP-FINAL-RECONCILIATION-PASS`
- Status: Development validation complete; production readiness not certified.
- Evidence: operator-provided A1, A2, B1, B2 and Phase C V2 execution results.

## 1. Scope and isolation

Runtime database: `dgcharge_iam_hardening_test`, loopback port 55433, cluster `dgcharge_otp_runtime_lab`, system identifier `7723201210625464580`. Isolated API port 3302. Runtime files: `D:\Projects\DGCharge\storage\otp-runtime\isolated-api`. Original backend and environment file unchanged during final verification; database listeners unchanged. No real SMS sent. Test records retained.

## 2. Authentication design

Driver registration, activation and password reset use purpose-bound six-digit OTPs, HMAC-SHA256, ten-minute expiry, 60-second request cooldown, five verification attempts and Argon2id password hashing. Configured request limits: three per phone and thirty per IP per fifteen minutes. Hash admission: five per phone and fifty per IP per fifteen minutes; two concurrent completions per service instance. These are configured controls, not all independently exhausted in runtime tests. Successful account mutation and audit insertion are atomic; reset revokes existing sessions. Valid OTPs for ineligible accounts may be consumed without linking a user.

## 3. Validation results

| Suite | Passed |
|---|---:|
| Historical regression | 790/790 |
| OTP HTTP A1 | 15/15 |
| OTP HTTP A2 | 20/20 |
| OTP concurrency B1 | 10/10 |
| OTP security B2 | 12/12 |
| Final reconciliation V2 | 14/14 |
| Total cumulative checkpoints | 861/861 |

Functional checkpoints alone: 847/847. Recovery (8/8), authentication preflight (6/6), diagnostic (5/5) excluded. This is cumulative evidence, not a fresh full regression run.

A1: registration, replay rejection, login, profile and financial isolation. A2: activation, two resets, old token/password rejection, suspended account rejection. B1: four concurrent completions returned one success, one 401 and two 429; exactly one account created. B2: expired OTP rejected, five wrong attempts persisted, hash admission and request limits returned 429, duplicate registration rejected, eight protected IAM fingerprints and eleven financial fingerprints matched.

## 4. Final reconciliation

| Record | Original | Final |
|---|---:|---:|
| Users | 12 | 16 |
| Drivers | 4 | 8 |
| Audit logs | 150 | 155 |
| OTP challenges | 0 | 11 |
| Sessions | 0 | 5 |
| Payments | 9 | 9 |
| Cash top-ups | 4 | 4 |
| Wallet transactions | 6 | 6 |
| Available balance (MMK) | 125000 | 125000 |
| Held balance (MMK) | 0 | 0 |
| Ledger balance (MMK) | 125000 | 125000 |
| Ledger sequence | 6 | 6 |

| Purpose | Total | Linked | Consumed unlinked | Unconsumed |
|---|---:|---:|---:|---:|
| Register | 7 | 2 | 1 | 4 |
| Activate | 1 | 1 | 0 | 0 |
| Reset | 3 | 2 | 1 | 0 |
| Total | 11 | 5 | 2 | 4 |

Invalid OTP states: zero. Sessions at verification: five total, two revoked, three active, zero expired. New audit events: two registrations, one activation, two resets. Historical audit subset: 150 rows, SHA256 `063f79edc2c6f487954beeedc1ca5c324f9c9720208318d47f177e3b95167438`, matched original export. Total historical plus new OTP action counts: register 3, activate 4, reset 14.

## 5. Financial fingerprint evidence

All eleven fingerprints matched the original export.

```text
dg_cash_topups|4|9953d06f2245b0ef9e53af57e4b9262d621345541b69501034c4fddaf04cef5a
dg_simulator_runs|5|6618ac5b253bcb20554926d32882be4f0f282a4f3571919ed52df23297f500d1
payment_methods|2|4fd21839ac843183b138b56ffbda6edac76f02760efa6fc13f0341feb0027983
payment_status_history|13|d14a89fbf3a4e4c62a2bff3cc9af3491722546c626a70d9ad648015285028e8e
payments|9|2527f1fc8f5e3ffe3a0621b1ba3c83f85a12d1cbcaf50d636bef54dbac7e7b87
wallet_accounts|1|761ce93805f7c61fbfce4e130d451168cbf649b86e3aecb9f54c2d1ea82ec75e
wallet_adjustments|0|e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
wallet_hold_transactions|0|e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
wallet_holds|0|e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
wallet_transactions|6|adcce8e8c269b9d53fadff91840ad755551b2df98faea2726a8007ef23d09d99
wallets|1|ed18a2c02411065e643bb339a11bf942d25e195cde6021465c54dda2009745d3
```

## 6. Permission boundary

Five OTP functions owned by `dgcharge_iam_owner`. Restricted login `dgcharge_auth_login` may execute `dg_otp_request`, `dg_otp_complete`, `dg_otp_hash_admit`, but not `dg_otp_consume` or `dg_otp_rate`. All five denied to PUBLIC and `dgcharge_app`. Restricted login lacks direct password-hash SELECT, user UPDATE, OTP UPDATE and session INSERT. General application compatibility privileges remain and must be migrated before revocation.

## 7. Incident and corrections

Runtime postgres authentication failed using both environment and native prompt. Scoped recovery changed only runtime postgres password; original HBA hash restored, passwordless login rejected, SCRAM verified. Cause of original failure unknown. Phase C V1 incorrectly expected one consumed-unlinked challenge and counted historical audit events as new. Read-only diagnostic established two consumed-unlinked challenges and historical audit counts. V2 verified exact challenge inventory, runtime audit links and historical audit fingerprint. No database repair was needed.

## 8. Remaining limitations

- Real SMS provider integration and production delivery tests deferred.
- IP-wide rate exhaustion and multi-instance concurrency not independently tested.
- Database attempt exhaustion independent of HTTP hash admission remains to be tested.
- Expiry used a controlled timestamp fixture rather than a full ten-minute wait.
- General application direct DML and sensitive SELECT privilege revocation remains Batch 03 work.
- Final reconciliation is read-only and not a production security certification.

## 9. Batch 03 handoff

Inventory current backend direct SQL and effective table/column/function privileges. Map each operation to approved restricted functions; add missing scoped functions and tests; migrate backend callers; verify positive and negative RBAC, scope, session and audit behavior; revoke compatibility grants only after callers are migrated; rerun regression and financial fingerprints. Start with read-only inventory in the IAM hardening lab on port 55432. Do not migrate or revoke privileges on production port 5432. Preserve OTP runtime evidence on port 55433.
