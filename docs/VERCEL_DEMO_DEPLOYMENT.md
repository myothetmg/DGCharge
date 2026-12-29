# DGCharge demo deployment

The full schema and reference-data migration to Supabase succeeded on December 29, 2026. The frontend and API were deployed as two Vercel Hobby projects from the `deployment` working tree, using a curated CLI source snapshot. Git-based automatic deployments have not been connected. The frontend proxies `/api/v1/*` to the API so browser authentication and its HTTP-only refresh cookie stay on one browser origin.

## Live deployment

- Admin: [https://dgcharge-demo.vercel.app](https://dgcharge-demo.vercel.app)
- API: [https://dgcharge-demo-api.vercel.app/api/v1/health](https://dgcharge-demo-api.vercel.app/api/v1/health)
- Supabase: `dgcharge-demo` Free project.
- Vercel: `dgcharge-demo` and `dgcharge-demo-api`, both on the account's Hobby team. Node.js 24, with runtime database credentials stored as Production secrets in the API project only.
- Hosted verification passed: root and nested React routes, JavaScript assets, process and database health through the frontend, demo administrator login, Secure and HttpOnly refresh cookie, session refresh, permissions, station list, and authenticated XLSX download. Test sessions were revoked afterward.
- The demo network now contains six fictional stations across Yangon, Mandalay, Nay Pyi Taw and Bago, twelve configured chargers with 21 connectors, three fleets, twelve drivers, nine assigned fleet vehicles, twelve personal wallets, two partners and three MMK tariffs. These records were seeded through the authenticated hosted application and verified through its API. The historical finance fixture is prepared separately and requires the administrator's private password prompt.

## Database and demo login

Run the following from a normal PowerShell window. The command prompts for the Supabase database administrator password and does not save that password.

```powershell
& D:\DGCharge\database\supabase\Invoke-ProvisionDemo.ps1
```

The script uses the private local credential bundle prepared in `tmp/supabase`, enables two restricted runtime login roles, creates a new fictional root admin and signing key, and checks the transaction pooler, permissions, PostGIS and session creation. Provisioning succeeded on December 29, 2026, with successful connection tests for both restricted runtime roles. Its status is recorded in `tmp/supabase/demo-provision.status`. Existing database objects and reference data are retained. If the provisioning transaction already succeeded, retrying with the same local credential bundle verifies the same account rather than generating a new one.

The local ignored files `tmp/supabase/demo-runtime.env` and `tmp/supabase/demo-login.txt` contain the API environment and the demo account login respectively. The runtime file contains server secrets. Import it into the API project only, and do not commit these files or expose the root account password to external audiences.

## Vercel project settings

The API and frontend projects were created with the following settings. If connecting Git later, select the `deployment` branch as the production branch. The verified project names and domains are used by the same-origin routing and browser origin configuration.

| Setting | API | Admin frontend |
| --- | --- | --- |
| Project name | `dgcharge-demo-api` | `dgcharge-demo` |
| Root directory | `apps/api` | `apps/admin` |
| Framework preset | NestJS | Vite |
| Node.js | 24.x | 24.x |
| Source branch for CLI snapshot | `deployment` | `deployment` |
| Include files outside project root | Enabled | Enabled |
| Build command | Preset default | `npm run build` |
| Output directory | Preset default | `dist` |
| Environment variables | Import `tmp/supabase/demo-runtime.env` into Production | None |
| Function region | Dublin (dub1) | Static CDN |

The API uses verified TLS to the Supabase Shared Transaction pooler on port 6543, with separate app and auth roles. Cloud runtime secrets must stay in the backend project. The frontend uses relative URLs and requires no database credentials or Supabase Data API keys.

The repository's root npm lockfile and shared TypeScript configuration must be available to both project builds. The five Excel templates are accessed through explicit file references for function tracing. The API supports uploads up to 4 MB on Vercel, so multipart requests fit the Hobby function payload limit; local development retains its 5 MB setting.

Both application builds and 104 API tests passed on Node 24.24.0. The local Vercel CLI was installed in `tmp/supabase/vercel-cli` and authorized by the account owner. Native Vercel local development could not start because Windows denied the CLI's cache symlink operation. The actual hosted Linux builds and end-to-end checks passed after making the ES2022 library and NestJS decorator compiler options explicit in the API tsconfig and correcting the template path for the reorganized API modules.

## Repeat deployment

The source snapshot under `tmp/supabase/vercel-source` includes only app source, manifests, deployment configuration, workspace compiler configuration and XLSX templates. Rebuild that snapshot from the current `deployment` tree before redeployment to avoid shipping stale files. It excludes raw database exports, credential files, local dependencies, and generated build artifacts. Deploy each project explicitly from that snapshot with the authenticated Vercel CLI.

## Role permission editor

The Roles page offers a searchable, module-grouped checkbox list and a confirmation showing the number of permissions added and removed. Root Administrator can edit the permissions of all other roles, including system roles. Admin can edit operational roles and custom roles that are not assigned to privileged administrator accounts. Root Administrator and the Admin role itself remain protected from delegated Admin edits. Database authorization verifies the signed session, effective catalog permissions, selected role, expected previous selection, and replay nonce. Successful changes revoke affected sessions and record the previous and new permission selections in the audit log.

Apply `database/migrations/004_role_permission_matrix.sql` using `database/supabase/Invoke-RolePermissionMigration.ps1` before promoting the new API and frontend deployments. The migration adds the existing permission management capabilities to the Admin role and introduces the dedicated signed matrix procedure. The isolated PostgreSQL 17 rehearsal passed root and admin editing, stale selections, protected-role denial, audit recording, and session revocation. Both application builds and 106 automated API tests passed.

The role matrix database migration succeeded on December 29, 2026. API `dpl_BSEynzoZpLWgeKbci5TARsKv3NwG` and frontend `dpl_3SdnZ42fFwrxtBLbSMRtWA2NUchJ` were promoted to the two live demo domains. The hosted verification exercised both root and admin accounts, saved and reopened the temporary role's permission changes, rejected a stale selection and protected-role changes, then removed the temporary role. The live frontend's Roles route served the updated confirmation assets, and its same-origin proxy successfully returned all nine roles and 70 catalog permissions for the Admin account. Test sessions were revoked.

A fictional `demo-permissions-admin@dgcharge.example` account is available for demonstrating delegated permission management. Its generated password is stored locally in the ignored `tmp/supabase/demo-permissions-admin-login.txt` file.

## Validation before the demo

1. Open the backend `/api/v1/health` and `/api/v1/health/database` endpoints. Both should return success.
2. Open the frontend domain and use the private demo credentials to sign in. Reload a nested admin route and verify the session survives.
3. Test a permission-protected API, station map, and Excel template download through the frontend domain.
4. The network seed is complete. To add the three fleet wallets, three personal vehicles, disabled fictional payment method, completed charging history and reconciled ledger entries, run `& .\database\supabase\Invoke-SeedDemoFinance.ps1` in PowerShell. Enter the Supabase administrator password at its secure prompt. The fixture is scoped to the demo project, uses its existing protected ledger posting procedure within a single transaction, and does not contact a payment processor or enable the test-only simulator. The ledger entries are posted at fixture import time; the simulated charging and payment history describes the previous 15 days.
5. Run `scripts/verify-demo-data.cjs` with the installed Node 24 runtime to check the visible demo records and wallet balances. The local `tmp/supabase/demo-network-manifest.json` identifies the fixture records. `scripts/seed-demo-network.cjs` is the repeatable network seed; avoid running the finance fixture again after modifying the demo balances manually.

Vercel Hobby is restricted to personal or non-commercial use. Stay on the Free Supabase plan and Vercel Hobby plan for an eligible demo. Supabase and Vercel can suspend inactive or over-quota projects.

## Infrastructure role permissions

Partners, Stations, Chargers and Tariffs are available to staff according to the corresponding view permissions. Their individual actions use the existing action-specific permissions. Charger configure and status operations retain signed session and effective permission verification in PostgreSQL.

Before promoting the updated application, run `database/supabase/Invoke-InfrastructurePermissionMigration.ps1` from the repository root and enter the Supabase administrator password. It applies migration `005_infrastructure_permissions.sql` and verifies the three signed charger procedures. The migration passed a PostgreSQL 17 rehearsal twice, and both application builds and all 107 API tests passed. After promotion, sign out and back in with the Operator account and verify the Infrastructure navigation and permitted actions.

Supabase migration 005 reported SUCCESS and the following Vercel deployments were promoted to the live demo domains:

- API `dpl_3gTZMtHvMmmNk72GT9R2RP2WPWYm`
- Admin frontend `dpl_DGjiFV5eE6UFsu2x2o5psTuyRof8`

Hosted Operator verification passed through the frontend proxy and an isolated Edge browser. Operator could expand Infrastructure, open Partners, Stations, Chargers and Tariffs, and read 2 partners, 6 stations, 12 chargers, 21 EVSEs, 21 connectors and 3 tariffs. Station create/update/delete and charger create, signed metadata/status update and delete passed with temporary records. Protected user and role API routes returned 403. The pre-existing Tariffs page is a placeholder; its API returned three tariff records. Temporary station and charger records were removed and the temporary Operator accounts were deactivated.

## Operational permission authorization

Operational staff access for the Dashboard, Drivers, Fleets, Vehicles, Excel Imports, Import History, Wallet Management, and Cash Reporting/Verification now follows effective action permissions. Staff account type authorizes global operational scope; fleet-manager account type restricts access to current fleet assignments. Personal driver operations retain ownership and active assignment checks. IAM and role-management protections remain in place. Cash reports and verification retain station scope, distinct collector and verifier, and assigned-verifier settlement checks.

Apply `database/migrations/006_operational_permissions.sql` with `database/supabase/Invoke-OperationalPermissionMigration.ps1` before promoting the staged deployments. The migration preserves signed wallet and cash function permissions, verifies active account membership and session scope, and applies effective allow and deny overrides. The PostgreSQL rehearsal verified permitted Operator wallet and cash actions, rejection at an unassigned station, and explicit permission denials. Both app builds and 109 API tests passed. Existing placeholder pages and unavailable operational UI features remain outside this authorization change.

Supabase migration 006 reported SUCCESS. The following Vercel deployments have been promoted to the live demo domains:

- API `dpl_3vGwDwMFKkQs6m9FJKSDfpuqTU3y`
- Admin frontend `dpl_6fbzPMcBirFN36ZUqvq9bv233QTo`

Hosted verification confirmed API and database health. An Operator account with its current assigned role can view all 3 fleets, 3 individual drivers, 9 fleet drivers, 9 vehicles and the fleet manager lists. An isolated browser showed permission-filtered dashboard cards, the Fleet & Drivers dropdown, and working Fleets, Individual Drivers and Fleet Drivers pages. The Vehicles route retains its existing placeholder. User and role administration and the driver-owned vehicle endpoint returned 403 for Operator. Import preview, Import History, wallet detail, wallet transactions and signed wallet status authorization passed after individual temporary grants; each missing permission was denied before the grant. Import preview committed no records and the signed wallet status check returned the existing status without changing the balance or status. Temporary grants were removed and temporary test accounts deactivated. Cash authorization was verified by the migration and local PostgreSQL integration rehearsal, since no live cash reporting UI/API controller is available.

## Main branch merge and migration 007

Merge `main` commit `f4b306c` into the deployment branch while retaining the committed deployment snapshot and the recovery branches `recovery/deployment-before-main-merge` and `recovery/main-before-deployment-merge`. The merged application includes charger registration confirmation, OCPP device classification and credential lifecycle, charger activity history, and the signed tariff workflow. The incoming root-role guards have been replaced by the existing application-user and effective-permission checks, including signed database verification. The previous permission matrix, operational scoping and Supabase deployment configuration remain effective.

Migration `007_charger_credentials_and_tariffs.sql` adds the two new tables, constraints, indexes, triggers and signed routines from the incoming schema. It adds six OCPP permissions and assigns them to Root Administrator, matching the incoming branch. Role and individual permission grants already present in the target are preserved. The tariff direct-rate and automatic creation strings are audit action identifiers; the signed workflow requires the existing `tariff.view` and `tariff.update` permissions.

Run `database/supabase/Invoke-ChargerTariffMigration.ps1` from the repository root before promoting the merged Vercel deployments. The script verifies target identity, validates the incremental migration and checks row counts for existing demo records within one transaction before committing. The PostgreSQL 17 rehearsal passed migrations 004 through 007, including scoped wallet/cash behavior, signed Operator OCPP credential generation/rotation/revocation and tariff creation/assignment/effective-rate resolution/direct-rate changes with explicit deny checks. The merged application builds successfully and 111 API tests (109 existing and 2 new authorization regression checks) passed. The historical demo finance seed now chooses connector-level tariff assignments when migration 007 is installed, retaining existing snapshots.

Migration 007 reported SUCCESS on December 29, 2026 and the merged deployments were promoted:

- API `dpl_6AVb2oa7F5vjSveCP7Lxvsz8itHS`
- Admin frontend `dpl_Dg8kyqf3LGtZfwXWTqNfkiW7wFqg`

The hosted smoke test passed API and database health, all 76 catalog permissions, Root OCPP credential metadata without password disclosure, and the preserved tariff revision. Operator could view 6 stations, 12 chargers, 3 tariffs, 3 fleets, 3 individual drivers and 9 vehicles, plus charger audit activity, signed connector tariff assignment/history and effective rate. Operator without OCPP credential permission received 403 and IAM remained protected. Browser testing confirmed the new Tariff Assignments page, Charger Activity tab and existing Drivers access. No operational demo records were mutated in the hosted smoke test, and the temporary test account was deactivated. The local merge commit is `e0372c4`, with both branches and recovery refs preserved.
