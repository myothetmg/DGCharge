# DGCharge Development Baseline

Version: 1.0
Baseline date: 2026-12-26
Status: Development baseline accepted
Production status: Not approved

## Project Configuration

- Project: DGCharge
- Root: D:\Projects\DGCharge
- Architecture: Monorepo
- Backend: NestJS and TypeScript
- Database: PostgreSQL 18
- Database name: dgcharge
- Database host: 127.0.0.1
- Database port: 5432
- API port: 3000
- API prefix: /api/v1
- Default language: English
- Supported languages: English and Myanmar
- Currency: MMK

## Application Scope

- Root Administrator Portal
- Operations Portal
- Finance Portal
- Station Operator Interface
- Fleet Manager Portal
- Station Partner Portal
- Driver Mobile Application

All application groups are included in the development scope.

## Development Policy

- Use the consolidated DGCharge environment.
- Do not create routine duplicate databases.
- Preserve existing financial and security controls.
- Review and back up before schema migrations.
- Maintain version-controlled migration history.
- Do not expose credentials in source code or documentation.
- Use simulators during development.
- Disable development-only simulator access in production.

## Runtime Commands

From the project root:

    npm.cmd run build
    npm.cmd run start

Do not start another API instance while port 3000 is occupied.

## Health Endpoints

- GET /api/v1/health
- GET /api/v1/health/database

Both returned HTTP 200 during Stage 05 closeout.

## Runtime Compatibility

The previously observed Node.js version was 26.15.1.
The project declared Node.js >=24 and <25.

Resolve this engine mismatch before standardizing the
development toolchain. Do not change runtime versions
without checking dependency compatibility.
