# DGCharge API Implementation Status

Version: 1.0
Baseline date: 2026-12-26

Base URL: http://127.0.0.1:3000/api/v1

## Registered API Groups

The following groups were observed in the Stage 04
NestJS startup route inventory.

| API Group | Status |
|---|---|
| /health | Registered and verified |
| /health/database | Registered and verified |
| /auth | Registered; selected security tests passed |
| /auth/driver | Registered |
| /users | Registered |
| /roles | Registered; selected write tests passed |
| /permissions | Registered |
| /fleets | Registered |
| /drivers/individual | Registered |
| /vehicles | Registered |
| /stations | Registered |
| /chargers | Registered |
| /evses | Registered |
| /connectors | Registered |
| /tariffs | Registered |
| /wallets | Registered |
| /imports | Registered |

Registration does not imply full functional verification.

## Authentication Routes

- POST /auth/login
- POST /auth/refresh
- POST /auth/logout
- POST /auth/logout-all
- GET /auth/permissions
- POST /auth/driver/otp/request
- POST /auth/driver/otp/complete
- POST /auth/driver/login
- GET /auth/driver/me

## Wallet Routes

- GET /wallets/me
- GET /wallets/:id
- GET /wallets/:id/balance
- GET /wallets/:id/transactions
- POST /wallets
- PATCH /wallets/:id/status
- GET /fleets/:fleetId/wallet

## Standard Response Envelope

    {
      "success": true,
      "data": {},
      "meta": null,
      "error": null,
      "request_id": "request-identifier"
    }

## Pending HTTP Implementation

- Wallet hold reservation
- Wallet hold capture
- Wallet hold release
- Wallet hold expiration
- Payment simulator
- Cash top-up reporting and settlement
- Charging session lifecycle
- Reservation lifecycle
- Remaining financial reporting and settlement operations

Existing database functions must be reviewed before
implementing their corresponding HTTP controllers.

Do not introduce duplicate financial write mechanisms.
