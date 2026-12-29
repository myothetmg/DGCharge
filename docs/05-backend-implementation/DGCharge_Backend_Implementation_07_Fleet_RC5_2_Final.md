# DGCharge Backend Implementation

## Module 06 - Fleet, Driver and Vehicle Management
## RC5.2 - Excel Upload and Workbook Parsing
## RC5.2.1 - Dependency Security Hardening

---

## 1. Release Status

Accepted for continued development.

Production acceptance remains pending.

## 2. Implemented Features

- Excel multipart file upload
- Excel workbook parsing
- Strict template header validation
- Physical Excel row tracking
- Empty workbook rejection
- Formula cell rejection
- Numeric phone rejection
- Duplicate row detection
- Existing database record detection
- Fleet scope authorization
- Preview-only import processing

## 3. API Endpoint

POST /api/v1/imports/upload

Content-Type: multipart/form-data

Fields:

- type
- fleet_id, where required
- file

Authentication: Bearer access token

## 4. Supported Import Types

- fleet-companies
- individual-drivers
- fleet-drivers
- fleet-vehicles
- vehicle-assignments

## 5. Workbook Security Limits

- XLSX files only
- Maximum uploaded file size: 5 MiB
- Maximum expanded archive size: 24 MiB
- Maximum ZIP entries: 128
- Exactly one worksheet
- Maximum data rows: 1000
- Maximum physical row index: 10001
- Strict column headers
- Text-based data cells
- Formula cells prohibited

## 6. Dependency Versions

- exceljs: 4.4.0
- yauzl: 3.4.0
- unzipper: 0.12.5 (override)
- uuid: 11.1.1 (override)

Production npm audit: 0 vulnerabilities
Full npm audit: 0 vulnerabilities

The overrides require continued compatibility
verification because they exceed ExcelJS's
original dependency ranges.

## 7. Verification Results

| Test Category | Passed | Failed |
|---|---:|---:|
| Automated Tests | 49 | 0 |
| Live Upload Tests | 12 | 0 |
| RBAC and Fleet Scope | 15 | 0 |
| Workbook Security | 9 | 0 |
| Total | 85 | 0 |

Backend Health: PASS
Database Health: PASS
TypeScript Build: PASS

## 8. Database Verification

| Entity | Count |
|---|---:|
| Fleets | 2 |
| Drivers | 4 |
| Vehicles | 6 |
| Permissions | 50 |
| Vehicle Driver Assignments | 4 |
| Active Assignments | 3 |
| Ended Assignments | 1 |
| Imported Test Fleets | 0 |
| Imported Test Drivers | 0 |
| Imported Test Vehicles | 0 |

The inspected business record counts remain
consistent with the previous baseline.

## 9. Vehicle Assignment Table

Canonical database table:

public.vehicle_driver_assignments

Columns:

- id
- vehicle_id
- driver_id
- assigned_by
- effective_from
- effective_to
- is_active
- created_at

The earlier verification script incorrectly
referenced vehicle_assignments.

No database schema correction was required.

## 10. Import Authorization

Root Administrator:

- All supported import types

Fleet Manager:

- Fleet Drivers within assigned fleets
- Fleet Vehicles within assigned fleets
- Vehicle Assignments within assigned fleets

Cross-fleet access is prohibited.

## 11. Import Transaction Status

RC5.2 supports preview-only processing.

Import commit is not implemented in this release.

Successful preview responses return:

committed: false

## 12. Outstanding Verification

- Positive vehicle assignment preview
- External link rejection integration test
- Concurrent upload resource limits
- Node.js 24 LTS compatibility
- Dependency override compatibility
- Production performance verification

Positive assignment preview is deferred to RC5.3
because all existing fleet vehicles are assigned.

Existing assignments remain unchanged.

## 13. Next Release

RC5.3 - Atomic Import Commit

Planned capabilities:

- User confirmation
- Server-side revalidation
- Authorization revalidation
- Duplicate protection
- Atomic database transaction
- All-or-nothing commit
- Rollback on failure
- Idempotency protection
- Concurrent import protection
- Audit integration

RC5.4 - Import History and Audit

---

End of document.
