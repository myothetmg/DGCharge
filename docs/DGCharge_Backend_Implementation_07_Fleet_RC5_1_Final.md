# DGCharge — Module 06: Fleet, Driver & Vehicle Management
## RC5.1 / RC5.1.1 — Import Preview Foundation

Date: 2026-12-24 (Asia/Yangon)

Status: Accepted development baseline with deferred integration tests; not production acceptance.

## Implemented scope
- Five XLSX templates: Fleet_Companies.xlsx, Individual_Drivers.xlsx, Fleet_Drivers.xlsx, Fleet_Vehicles.xlsx, Vehicle_Assignments.xlsx.
- GET /api/v1/imports/templates/:type — authenticated binary template download.
- POST /api/v1/imports/preview — JSON rows, type and fleet_id for fleet-scoped imports; 1–1000 rows.
- Root administrator can preview all types. Fleet managers may preview fleet drivers, vehicles and assignments only for assigned fleets, subject to permissions.
- Normalization, required fields, duplicate detection, row-level errors and assignment availability checks.
- Preview response includes total, valid, invalid, errors, ready and committed=false. No business records committed.
- Permission import.preview granted to root_admin and fleet_manager; 50 permissions total.

## RC5.1.1 hotfix
Global ResponseEnvelope was serializing StreamableFile as JSON. The downloaded Fleet_Companies.xlsx was 17,879 bytes instead of 5,058. The interceptor now passes StreamableFile through unchanged, preserving JSON and HTTP 204 behavior. No database migration or new dependencies for the hotfix.

## Verification evidence
| Test group | Passed | Total |
|---|---:|---:|
| Automated regression | 43 | 43 |
| Root preview | 16 | 16 |
| Root binary download | 5 | 5 |
| Fleet scope security | 14 | 14 |
| Template authorization | 7 | 7 |
| Total across listed groups | 85 | 85 |

Backend/database health and live JSON regression also passed. All five downloaded files matched original SHA256 hashes and XLSX ZIP structure.

| Template | Bytes |
|---|---:|
| Fleet_Companies.xlsx | 5058 |
| Individual_Drivers.xlsx | 4990 |
| Fleet_Drivers.xlsx | 4990 |
| Fleet_Vehicles.xlsx | 5008 |
| Vehicle_Assignments.xlsx | 4997 |

## Final database checks
Fleets: 2; drivers: 4; vehicles: 6; active assignments: 3; permissions: 50. Test fleets, vehicles and drivers: zero. These checks establish unchanged selected counts and absence of test records, not a full database diff.

## Outstanding and limitations
- Positive vehicle assignment preview deferred because all existing fleet vehicles are assigned; use an isolated fixture.
- Boundary tests, concurrency, performance and cross-fleet duplicate information disclosure review remain outstanding.
- Actual Excel upload/parsing, persistent preview batches, confirmation, atomic commit, history and audit are not implemented in this release.
- Backup archive listing passed previously; full restore not verified.

## Next releases
RC5.2: multipart XLSX upload and workbook parsing, reuse preview validation. Proposed limits: 5 MB and 1000 data rows; reject formulas and malformed workbooks, skip empty rows while preserving original row numbers. Apply bounded decompression and strict header validation.
RC5.3: persistent batch and atomic confirmation, revalidate authorization and duplicates at commit time.
RC5.4: import history, audit and final regression.

## Installation baseline
D:\Projects\DGCharge. Preserve RC5.1 and RC5.1.1 packages and backups. No reinstall or database reset required to proceed.
