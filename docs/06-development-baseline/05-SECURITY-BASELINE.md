# DGCharge Security Baseline

Version: 1.0
Baseline date: 2026-12-26

## Authentication

- Staff authentication
- Driver authentication
- Driver phone verification
- Argon2 password hashing
- JWT access tokens
- Refresh token rotation
- Session revocation
- Session family tracking
- Refresh replay protection

## Identity and Access Management

- Root administrator
- Role-based access control
- Permission-based authorization
- User-specific permission overrides
- Station-scoped access
- Fleet-scoped access
- Finance role separation

Permission enforcement must occur on the server.
Frontend visibility is not an authorization control.

## Sensitive Database Operations

- Signed IAM operations
- Signed wallet operations
- Signed financial operations
- HMAC verification
- Session validation
- Replay protection
- Restricted database roles
- Audit enforcement

## Financial Security

- Atomic balance updates
- Wallet ledger integrity
- Wallet hold integrity
- Idempotency enforcement
- Concurrent spending protection
- Financial audit records
- Separation of cash reporting and settlement
- Refund approval separation

## Verified Integration Results

| Verification Group | Passed |
|---|---:|
| Read API verification | 13 |
| Session security verification | 10 |
| IAM HTTP verification | 9 |
| Concurrent wallet verification | 12 |
| Backup and restore verification | 8 |
| Total | 52 |

The concurrent wallet verification used a restored database.

## Outstanding Security Work

- Full staff management HTTP verification
- Complete financial HTTP authorization verification
- Live payment provider integration security
- OCPP transport and charger authentication security
- Production secret management
- Production deployment hardening
- Complete role and permission coverage

The existing payment simulator contains a test-database
name restriction. A secure development configuration
must replace this restriction before simulator use in the
consolidated development environment.

Do not simply remove the simulator restriction.

## Production Readiness

Not approved.
