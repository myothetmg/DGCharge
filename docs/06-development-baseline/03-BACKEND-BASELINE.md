# DGCharge Backend Baseline

Version: 1.0
Baseline date: 2026-12-26

## Technology

- NestJS
- TypeScript
- PostgreSQL
- node-postgres
- Argon2
- JSON Web Tokens
- ExcelJS

## Backend Workspace

    apps/api/
        src/
        dist/
        test/
        package.json
        tsconfig.json

## Source Organization

    src/
        auth/
        core/
        fleet/
        imports/
        inventory/
        users/
        wallet/
        app.module.ts
        main.ts

## Architecture Principles

- Separate authentication database access from general
  application database access.
- Enforce permissions at the backend.
- Use signed database operations for sensitive writes.
- Keep financial operations transactional.
- Validate incoming requests.
- Return standardized API responses.
- Maintain request identifiers for troubleshooting.

## Verification

- TypeScript validation: PASS
- API health: PASS
- Database health: PASS
- Permanent integration: PASS

These checks do not represent a complete automated test suite.

## Outstanding Backend Work

- Wallet hold HTTP controllers
- Payment and cash settlement HTTP controllers
- Secure payment simulator environment configuration
- Charging session lifecycle integration
- Reservation lifecycle integration
- OCPP protocol runtime integration
- Remaining reporting and partner settlement interfaces
- Complete endpoint-level authorization testing
