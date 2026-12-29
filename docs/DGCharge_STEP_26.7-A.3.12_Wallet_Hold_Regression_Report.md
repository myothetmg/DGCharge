# DGCharge — Wallet Hold Lifecycle & Concurrency Regression Report

**Step:** 26.7-A.3.12  
**Disposition:** Test-scope sign-off; production approval pending  
**Evidence:** User-supplied PostgreSQL/PowerShell execution logs and project regression history. No independent server execution by the report author.

## 1. Executive summary

Payment runtime preflight, wallet credit/debit, and wallet hold regression checks passed within the tested scope. The temporary concurrency database was deleted with explicit authorization. The original database was verified after deletion using 14 table counts and 10 SHA-256 fingerprints.

| Module | Passed | Total |
|---|---:|---:|
| A.1 Payment runtime preflight | 10 | 10 |
| A.2 Wallet credit/debit | 152 | 152 |
| A.3 Wallet hold lifecycle and concurrency | 320 | 320 |
| Total | 482 | 482 |

These are numbered verification checks, not necessarily distinct test cases. Recovery checks are not counted twice. A.3.12 is documentation sign-off and adds no runtime checks.

## 2. Hold regression coverage

| Step | Scope | Result |
|---|---|---:|
| A.3.1 | Engine contract | 12/12 |
| A.3.2 | Reserve | 18/18 |
| A.3.3 | Capture | 24/24 |
| A.3.4 | Release | 24/24 |
| A.3.5 | Expiration | 12/12 |
| A.3.6 | Invalid operations | 19/19 |
| A.3.7 | Double spending | 18/18 |
| A.3.8 | Replay and idempotency | 20/20 |
| A.3.9 | Frozen and closed wallets | 20/20 |
| A.3.10 | Audit and ledger integrity | 15/15 |
| A.3.11 | Concurrency and cleanup | 138/138 |
| Total | | 320/320 |

## 3. Concurrency evidence

| Step | Scope | Result |
|---|---|---:|
| A | Clone preparation | 6/6 |
| B | Concurrent reserve | 10/10 |
| C | Concurrent capture | 10/10 |
| D | Concurrent replay (recovered verification) | 10/10 |
| E | Reserve-first vs direct debit | 10/10 |
| F | Reconciliation | 12/12 |
| F.1 | Concurrent direct debit | 10/10 |
| F.2 | Debit-first vs reserve | 10/10 |
| F.3 | Cross-engine key conflict, both directions | 10/10 |
| F.4 | Final reconciliation | 15/15 |
| G.1 | Cleanup preflight | 10/10 |
| G.2 | Controlled deletion | 10/10 |
| G.3 | Original preservation | 15/15 |
| Total | | 138/138 |

Transaction-ID lock contention was observed for competing balance mutations. Advisory lock contention was observed for replay and cross-engine same-key conflicts. Expected rejection SQLSTATEs included 55000 (insufficient balance or hold amount exceeded) and 23505 (key conflict).

Final clone allocation: 125,000 MMK = 1,000 available + 40,500 held + 70,000 captured + 13,500 direct debits. Ledger balance 41,500 MMK, posting sequence 11, three holds, five hold events, eleven ledger rows, 160 audit rows. Reconciliation difference zero.

## 4. Original database preservation

- Original: `dgcharge_rc47_test`, OID 78803, owner postgres.
- Deleted clone: `dgcharge_rc47_hold_concurrency_test`, former OID 89650.
- Deletion was non-FORCE; no active clone connections, prepared transactions, replication slots or subscriptions were detected by the deletion guards.
- G.3 completed 15/15 checks in a read-only transaction and rolled back.

| Table | Final count |
|---|---:|
| wallets | 1 |
| wallet_accounts | 1 |
| wallet_transactions | 6 |
| wallet_holds | 0 |
| wallet_hold_transactions | 0 |
| wallet_adjustments | 0 |
| payments | 9 |
| payment_status_history | 13 |
| dg_simulator_runs | 5 |
| audit_logs | 150 |
| dg_cash_topups | 4 |
| charging_sessions | 0 |
| charging_session_payments | 0 |
| charging_payment_allocations | 0 |

Original wallet: active, MAIN account, available 125,000 MMK, held 0, ledger 125,000, posting sequence 6. Six historical credits: 50,000; 25,000; 10,000; 15,000; 20,000; 5,000 MMK.

### Verified SHA-256 baseline

UTC; SHA-256 of UTF-8 newline-separated `to_jsonb(t)::text` rows ordered by `t.id`, except payment_status_history ordered by `to_jsonb(t)::text COLLATE "C"`. Empty tables hash the empty string.

```text
wallets=ed18a2c02411065e643bb339a11bf942d25e195cde6021465c54dda2009745d3
wallet_accounts=761ce93805f7c61fbfce4e130d451168cbf649b86e3aecb9f54c2d1ea82ec75e
wallet_transactions=adcce8e8c269b9d53fadff91840ad755551b2df98faea2726a8007ef23d09d99
audit_logs=063f79edc2c6f487954beeedc1ca5c324f9c9720208318d47f177e3b95167438
payment_status_history=d14a89fbf3a4e4c62a2bff3cc9af3491722546c626a70d9ad648015285028e8e
payments=2527f1fc8f5e3ffe3a0621b1ba3c83f85a12d1cbcaf50d636bef54dbac7e7b87
dg_simulator_runs=6618ac5b253bcb20554926d32882be4f0f282a4f3571919ed52df23297f500d1
wallet_holds=e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
wallet_hold_transactions=e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
wallet_adjustments=e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
```

## 5. Findings and limitations

| ID | Disposition |
|---|---|
| WS-01 | Open: application has direct column-level wallet/account status update grants; authorization boundary needs remediation. |
| WS-02 | Open: closure and status consistency rules and mandatory lifecycle audit need review. |
| WS-03 | Verified historical replay before status checks without new financial side effects. |
| WS-04 | Protected balance/sequence columns denied to app for direct writes in tested grants. |
| WL-01 | Open: trusted ledger caller must validate business references; synthetic adjustment references were used. |
| WL-02 | Concurrent debit and hold/debit scenarios verified; other posting combinations not exhaustively tested. |
| WH-01 | Open: secure charging service integration. |
| WH-02 | Open: linked session/payment ownership validation. |
| WH-03 | Open: linked expiry policy, capture after expiry and expiry scheduler. |
| WH-04 | Tested concurrent reserve, capture, replay and cross-engine conflicts passed; other races remain outside scope. |
| WH-05 | Hold event audit structure and tested payloads verified. |
| WH-06 | Open: deterministic event ordering when timestamps coincide. |
| TS-02 | Original concurrent replay harness failed payload comparison after commits. Read-only recovery verified stored payload and financial effects; original harness defect not independently diagnosed. |

Additional limitations: TRUNCATE on wallet_transactions and audit_logs was blocked by FK dependencies; their append-only TRUNCATE triggers were inspected but not exercised directly. Some mixed frozen/active and linked expiry scenarios, hold replay actor/wallet mismatch, API-level concurrent retries and live provider integrations remain untested. PowerShell NativeCommandError messages accompanying PostgreSQL NOTICE output did not invalidate the successful commit and verification evidence.

## 6. Sign-off and next step

A.3 test-scope regression: PASS. A.3.12 documentation complete; no additional runtime count. Original financial baseline preserved within the verified counts and fingerprints. Production readiness is NOT approved. No assertion is made about untested tables or external systems.

Next: STEP 26.7-A.4 — Cash Payment Runtime Regression, beginning with read-only contract and authorization preflight. Verify report/settle functions, signed session proof, station scope, separation of duties, idempotency, ledger and audit atomicity before executing rollback-only runtime tests.
