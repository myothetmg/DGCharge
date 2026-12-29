# Batch 01F administration

## Deployment status

Deployed on 27 December 2026 to dgcharge on PostgreSQL 18.7. The production build and database passed the checks below. Do not reapply the migration. Authenticated workflows were tested against the isolated restore. No live administrator credentials were used for browser tests.

## Interface

The React admin shell retains the sidebar, route permission checks and logout. Staff login and restored browser sessions obtain full_name from user_profiles after authentication. The header falls back to the authenticated email when there is no profile name. The globe selector persists dg.language in localStorage. English is the default. administration-language.ts provides English keys, Myanmar labels and permission terminology. Database-defined codes, names and audit actions retain their stored values.

Master Theme V1.0 uses navy #081D31, teal #008B8B, green #22E34B, slate #F1F5F9, white cards, #0F172A text, #E0F5F5 controls, #CBD5E1 borders and #DC2626 errors. Inter and Noto Sans Myanmar are the preferred fonts. catalog.css supplies shared 14px tables, cards, controls, status indicators, 40px buttons, responsive dialogs and 8px corners. Native dialog handles focus, keyboard dismissal and nested confirmations. AccessPage handles user search, role and status filtering, pagination, profile and security. Catalog handles roles, permissions and the module matrix.

## API

All paths are under /api/v1. AuthenticationGuard validates the session. PermissionGuard requires every declared permission. Administration also requires root_admin. Use the existing JSON success envelope. Bearer credentials stay in the request header.

| Method and path | Contract |
| --- | --- |
| GET /users | page, limit, search, role, status. Returns items with current role codes, total and pagination |
| GET /users/:id | Profile, current roles, station_scope and assigned station UUIDs |
| GET /users/station-options | user.view and station.view. Station ID, name and city or address for non-deleted stations |
| POST /users | full_name, email, optional username and phone, initial_password, roles (1–5), scope, stations, reason for identity or scope operations |
| PATCH /users/:id | Required reason. Optional full_name, identity {username,email,phone}, roles, scope, stations and transition. One database transaction |
| GET /users/:id/effective | Permission code, inherited flag and current override id/effect. Deny takes precedence, then allow, then inheritance |
| POST /users/:id/permission-overrides | permission_code, effect allow or deny, reason |
| DELETE /users/:id/permission-overrides/:id | Override UUID and JSON reason to restore inheritance |
| GET /users/:id/sessions and /users/:id/audit-logs | Latest 100 entries per endpoint, no credential material |
| POST /users/:id/password-reset and /users/:id/sessions/revoke-all | reason and, for reset, new_password |
| GET /roles and /roles/:id/permissions | Assigned user and permission counts, current grants |
| POST /roles and PATCH /roles/:id | Create custom role with role_code, role_name and optional description. Update name |
| PATCH /roles/:id/permissions | expected_ids and permission_ids arrays. Stale state returns conflict. Empty desired set clears grants |
| GET /permissions | Controlled catalog with module, action, description and assigned role codes |

## Migration and authorization

001_administration.sql SHA-256 43398AABDAAEC01B2118A6057974364CBF76E1B390CC834EF02741DD13DBA81A. The migration runs in a transaction and is intended for one application on the verified baseline. It changes users, adds normalized email, phone and username indexes, initializes scope from unrevoked assignments and replaces the existing JSON management, credential and cash actor functions. It restricts execution of the new scope trigger and grants column and assignment access to dgcharge_iam_owner only. No new app or authentication-login grants. Existing signed functions retain their owners, fixed search paths, nonce checks, expiry, session verification, permission checks and audit logic.

Identity changes clear verification timestamps for changed contacts and revoke sessions. Driver identity and role changes use the separate driver workflow. Self and root mutations are protected. Account transitions are active to suspended or inactive, suspended to active via reactivate, and inactive to active via activate. A status change requires confirmation and reason. Custom role assignment permits active custom roles alongside approved staff roles. Changes to managed assignments preserve other system roles. The permission matrix serializes on the signed IAM advisory lock, validates the expected selection, revokes removed entries and signs additions in batches of at most 50 in one transaction. Failed operations roll back together.

Scopes are none, selected or all. Existing explicit assignments become selected. Other non-root users default to none. All includes future non-deleted stations without granting permissions. Site attendants require explicit assignments. The Nest scope service and dg_cash_actor check assignments or all scope. Cash report and settlement call dg_cash_actor. Root-only inventory routes retain their existing restrictions. GET /auth/access-check/station/:id and /auth/access-check/finance/:id require station.view or finance.view respectively and enforce station scope. Unparameterized checks report permission availability only.

## Controlled definitions and replay protection

- database/migrations/001_administration.sql adds the identity, assignment and scope changes described above.
- database/migrations/002_cash_permissions.sql adds cash.report and cash.verify, the existing functions’ required codes. SHA-256 5CFB1A412EAAAE278F178964A9F955FDBF03CBB50714687FAB7FA0FFE54075C4. No assignments or grants are made.
- database/migrations/003_signed_replay_and_scope.sql records a one-use identifier derived from each validated legacy change or revocation proof. Duplicate proofs, including identical requests signed in the same second, fail closed. Cash reporting rechecks the operator’s authority before returning a previous result. SHA-256 4AAD9A72AEC7838A2FC1B74BE51A45924648C220EC56B27A121F345F27F55FC9.

The acceptance restore retained all five IAM function owners, fixed search paths and SECURITY DEFINER flags. PUBLIC had no execute rights on those five routines. No privileges were added to dgcharge_app or dgcharge_auth_login.

## Acceptance evidence

Final tests ran with Node 24.24.0, PostgreSQL 18 and the verified dump restored on loopback port 56183 as isolated01f_acceptance. npm.cmd run build --workspace apps/admin and npm.cmd run build --workspace apps/api both passed. npm.cmd test passed 103 tests with zero failures and zero skipped. Integration and browser tests are additional programs, outside that count.

| Requirement | Verification and limits |
| --- | --- |
| Header and theme | Source review of master.css, catalog.css, AdminLayout and shared dialog. Staff login and bearer identity returned the fixture’s actual profile name. Edge exercised the header, language preference and logout. No pixel-by-pixel visual audit. |
| User list and dialogs | Edge exercised live Nest routes with an isolated session, three row actions, search, add, focus, required-field validation, native close request, unsaved-change confirmation, same-dialog view-to-edit, status confirmation and security. Pagination, summary and filter controls reviewed in source. |
| Identity and roles | Signed creation with multiple roles including a custom role. Login and identity update, invalidation of the previous login, verification clearing, normalized phone and username collisions and duplicate email rollback tested. Driver identity stays in its established workflow. |
| Role and permission management | Created, edited and removed an isolated custom role. Tested individual grants and revokes, a full 62-code selection across batches, stale state, empty set, failure rollback and protected roles. Edge saved and reopened a preselected matrix and inspected a permission. No arbitrary definition editor. |
| Overrides and status | Tested inherited grant with deny, effective login denial, removal, restored inheritance, allow, invalid status change, blank reason and all four valid transitions. Tested root protection and signed non-root rejection. |
| Sessions and audit | Active sessions were revoked on identity, scope, status, password and explicit revocation. Old password rejected, replacement accepted. Checked audit action coverage and reason without returning password material. Revocation uses the existing revoke-all endpoint. |
| Operations | Exercised station permission guard and scoped checks for none, selected, all, unassigned and future stations. Non-root inventory list and create attempts remained forbidden for stations, chargers, EVSEs and connectors. Scope does not relax the existing root-only inventory policy. |
| Finance | Tested site attendant selection and all-scope rejection, permission denial, wrong station, no scope, all scope, duplicate report, mismatched amount, scope removal before a repeated report, wrong-station settlement, successful signed settlement and idempotency. A temporary station, payment method, wallet, staff, driver and assigned permissions existed only in a rollback transaction. No real funds moved. |
| IAM security | Exercised signed change, credential, management, JSON management and revoke-session contracts with replay rejection. Also rejected modified proofs, invalid requests, direct scope mutation and direct ledger posting. |
| Localization | English is default. Edge checked Myanmar table text and persisted preference. Source review covered localized controls, errors, validation and permission terms. Names, raw codes, audit actions and user-entered data retain stored values. No independent linguistic review. |
| Deployment | Approved transaction committed. Database, API health, access denial, frontend assets and Edge redirects verified on port 3000. Live authenticated administrator sign-in remains untested. |

Run tests/administration-isolated.cjs and tests/administration-browser.cjs with node.exe --env-file=.env against the disposable acceptance cluster only. The browser script accepts a temporary profile parent directory argument. It starts a Nest test module with real guard, cookie rotation, API, transaction and signed function code and serves the production assets to a fresh headless Edge profile. The initial session is seeded only inside the test transaction. Staff password login is tested separately. A previous harness could time out with reused profiles. The final run used a new profile. The older isolated01f scratch database predates the unique phone index and failed the normalized duplicate test. Both programs are now pinned to the clean acceptance restore.

## Wallet assertion review

The pre-change tests.tar was compared to the working tests. The hold test still checks exact amount and supplied client identity, and additionally checks complete signed payload, actor, session, HMAC, missing identity and conflict mapping. The two legacy LedgerService.post expectations were incompatible with the existing unconditional 403. They are replaced by explicit denial checks with and without a supplied client. The original direct-post success and HTTP 409 paths cannot be exercised without re-enabling forbidden posting. The signed settlement regression now verifies the exact credit, wallet, reference, actor and key, SQLSTATE 23505 on conflicting reuse, one posting after repeated settlement and rollback of both ledger and payment state in the same transaction. No wallet production code changed.

## Backup and recovery

Source and test archives are in D:\DGCharge-Recovery\01F-20261226-235324. Ignore the failed zero-length dump attempts. Archive SHA-256 values follow.

- source.tar 3756BC178E4362AA85D043E6FF0CBB8C88BDAFCB7764C7100569BB4C60DC0385
- tests.tar 75EAE901FEDAE1879779745A36F321DC69080F945774D893AC131C3DD8F5CC2E

The administrator backup directory is D:\DGCharge-Recovery\batch01f-pre-migration-20261227-000010386.

- database.dump 6DFC16273CC1BC46DDB8077AA074B7C6D6C06CF7EBB42C4BA1627C5E7AA5DF18
- schema.sql 4189EC51925B0AC86658393D7BB7E9F0DFBE074EFD2EB484BBF8526ED9220462

The full dump was read by pg_restore and restored into a separate cluster. Schema text matched the baseline excluding pg_dump restriction tokens. A read-only main preflight matched six routine bodies, 8 users, 60 permissions, zero current assignments and no new scope column. The baseline’s inactive station and absence of an enabled payment method remain unchanged.

## Historical deployment and recovery procedure

1. Require explicit live approval and an authorized administrator connection. Keep credentials out of scripts and chat. Recheck the backup hashes and refresh the backup if state has changed. Coordinate a maintenance window and stop writes before migration.
2. Use scripts/admin-01f-bundle.cjs to verify SHA-256 and combine the three migration bodies under one transaction. The bundle checks database, loopback host, port, PostgreSQL major version, source routine fingerprints, permission definitions and initialized scopes. Avoid applying individual files independently. The reviewed live input is D:\DGCharge-Recovery\01F-20261226-235324\01F-reviewed-main.sql with SHA-256 8F33CDB911237884AF1DBD0B67A205A02816D7E284B4D3D4B65E607C614C6950. Use psql.exe -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 5432 -d dgcharge -U <administrator> -f <verified-file> only after approval.
3. The isolated dry run used --dry-run isolated01f_acceptance. ROLLBACK returned 8 users, 60 permissions and no scope column. The isolated --apply run committed 8 users and 62 definitions. All tests rolled back their writes, leaving 9 roles, 0 payments, 0 ledger entries, 0 cash top-ups, 0 assignments and 0 cash role grants.
4. On failure before commit, close the failing psql session or issue ROLLBACK. Check the original counts and absence of station_scope, then restart the previous builds. Do not continue with a partial release.
5. After commit verify the postconditions, root login and permissions, user/role/permission lists and logout before reopening writes. If validation fails, keep writes paused, preserve a post-failure backup, compare source.tar and tests.tar in a separate directory, and restore previous application artifacts selectively. Restore the verified full dump to another database and reconcile any subsequent user and financial records. Use an approved corrective migration or controlled cutover after reconciliation. Never drop, replace or clean the live database as a rollback shortcut. A committed migration cannot be reverted with ROLLBACK.

## Live acceptance record, 27 December 2026

The administrator ran scripts/Invoke-DGCharge01F.ps1 with SHA-256 4B5AE30BDDA2656489F6D7B146F7D134881294C85A6F5373EA250710C3255A14. The runner verified a fresh restore, paused the previous API, applied the guarded transaction and restarted the upgraded release. The original attempts and their stale or empty backups are superseded. Use the successful pre-migration recovery folder below for any recovery assessment.

- Recovery folder D:\DGCharge-Recovery\01F-release-20261227-005237-292
- Verified restore restore01f_20261227005254345 in the isolated cluster
- database.dump SHA-256 76405099E86A454F3CE86C66036BFA7D58D2BA3FDB91FC2E588C9980C2EB4181
- schema.sql SHA-256 E0F2CEB4BA10E6045CE8800FDB7AD0188A6019650CB7A7F13D902941BFB67C96

Both backup file hashes matched verification.txt. Independent checks confirmed cluster 7721773128836526484, 8 users, 9 roles, 62 permission definitions, no payments or ledger entries, enabled scope guard, both replay checks and five protected signed functions. The trigger function denied PUBLIC, dgcharge_app and dgcharge_auth_login execution. No cash role grants or active station assignments existed. All eight stored scopes are none, with the root exemption retained. Non-root station and cash operations require explicit authorization.

The listener was PID 26040 at verification. Both health routes returned 200. UsersService read-only list and detail queries succeeded for all eight records. Six protected API requests without credentials returned 401 and null data. The three administration routes and both JS and CSS assets matched the build byte for byte. Headless Edge confirmed the login redirect and form on all three routes without protected table data after waiting for navigation. A previous fixed-time capture was inconclusive for two routes.

The authenticated Edge and Nest suite, signed IAM checks and cash settlement regressions passed again on isolated01f_acceptance. Test writes rolled back and the isolated server stopped. No live administrator sign-in or live financial mutations were performed. For recovery after commit, preserve subsequent changes and use the reconciliation procedure above. Do not run the migration again.
