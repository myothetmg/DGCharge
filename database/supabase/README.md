# DGCharge Supabase migration preparation

## Source verification

Use `DG_Database_full.sql` in the repository root. Despite its filename extension, it is a PostgreSQL custom-format archive, created from PostgreSQL 18.7 with pg_dump 19.0 on December 29, 2026. Its SHA-256 is `F77491921428DFB569B0338398005C5278B27706908526E849DA065C25CDD511`.

`pg_restore` 18.7 decoded all 1,656 archive entries and restored them into a disposable, network-isolated PostgreSQL 18 instance. The archive contains 251 standalone constraints, 279 foreign keys, 282 standalone indexes, 18 triggers, 55 functions and 171 table-data entries. The restored database has 170 application tables and 170 application primary keys, plus the extension's spatial reference table and primary key. It occupies 27,317,951 bytes.

The former `DG_Database.sql` and identical `database/BK/DG_Database.sql` backup omitted the post-data section. Both originals were preserved. Use the newly verified full archive. The two root-level backup files are Git-ignored because they contain account records, credentials, session information and private signing material.

The full backup contains 10 users, 303 sessions, and one private signing-key row. The migration includes only the verified schema and five non-personal reference tables. No original user, session, OTP, payment, driver, inventory or signing-key data is included. Runtime passwords and the new demo identity and signing key will be provisioned separately.

## Target inventory

- Project: `dgcharge-demo` (EU West Ireland), project ref `yjcweccxqyoqetwwztdv`.
- Shared session pooler: `aws-1-eu-west-1.pooler.supabase.com`, port 5432, database `postgres`, user `postgres.yjcweccxqyoqetwwztdv`.
- PostgreSQL 17.12, empty project reported 11 MB.
- btree_gist 1.7 and PostGIS 3.3.7 available; pgcrypto 1.3 installed.
- Data API disabled. The application will connect through its NestJS backend.

## Prepared files

- `01_prepare_target.sql`: validates the empty target, installs required extensions in `extensions`, provisions least-privilege roles, and sets runtime role search paths. Login roles are created as NOLOGIN until new passwords are assigned.
- `prepare_migration.py`: transforms the full schema into target-compatible SQL and filters the data export to an explicit metadata allowlist. All other data is omitted.
- `../../tmp/supabase/full-migration/02_schema.sql`: locally generated application schema, including indexes, foreign keys, triggers, distinct function owners and ACLs.
- `../../tmp/supabase/full-migration/03_reference_data.sql`: roles, permissions, role account types, role permissions and OCPP protocol versions, in FK dependency order.
- `04_validate_schema.sql`: removes temporary owner CREATE grants, then verifies schema object counts, seed counts, sensitive tables remain empty, and authentication role isolation.
- `Invoke-Migration.ps1`: executes the four files with the locally available Docker PostgreSQL client, using certificate verification and psql's interactive password prompt.

The generated SQL lives in the ignored `tmp/supabase/full-migration` directory. To regenerate it from the local offline extracts, run `python database/supabase/prepare_migration.py tmp/supabase/full-source-schema.sql tmp/supabase/reference-source.sql tmp/supabase/full-migration`.

## PostgreSQL 17 rehearsal

A network-isolated PostgreSQL 17.5/PostGIS 3.5.2 container was used to emulate a hosted database with a non-superuser `postgres` migration role and extensions owned by a separate administrator. The four migration files ran in a single transaction. The result contained 170 application tables, 170 primary keys, 279 foreign keys, 533 total indexes (including constraint indexes), 18 user triggers, 70 permissions, 9 roles, 96 role-permission mappings, 9 role-account-type mappings and 2 OCPP protocol versions. Users, sessions and signing-key tables were empty. Authentication role privilege checks passed.

Source extensions were installed in `public`, so qualified spatial and pgcrypto references were relocated into `extensions`. Platform-managed extension comments and explicit extension-object ACLs were omitted. Required crypto execution permissions are checked by the validation script. The application backend's remaining `public.digest` calls need to use the configured extension schema on Supabase and its database client needs cloud TLS support.

PostgreSQL 17's non-superuser CREATE FUNCTION rejected the custom `dgcharge.import_batch` function SET clause. The custom setting is only read by the import audit trigger in the source and set by the app import transaction. The adapted schema restricts the trigger's batch linkage to `current_user = 'dgcharge_app'`, so security-definer operations under their distinct owner roles cannot be attached to an import batch. A rollback-only regression test confirmed that a direct app audit insert receives a link with a batch ID, while an insert as the IAM owner with the same setting does not. No audit trigger was disabled.

The rehearsal verifies PostgreSQL 17 compatibility and an approximate managed-role environment. The live Supabase permissions and older PostGIS 3.3.7 target have not yet been tested. The original role definitions and memberships are not included in a single database pg_dump; the prepared least-privilege role definitions are inferred from the archive ACLs and the existing auth connection design. Runtime account permissions still require application-level validation.

## Apply to Supabase

1. Confirm the existing demo project is still empty and the Data API is disabled. Run [preflight.sql](preflight.sql) if needed to check the installed extension schemas. pgcrypto must be installed in `extensions` for the prepared migration.
2. In Supabase Database Settings, download the database CA certificate. Store it locally in the ignored `tmp/supabase` folder as `supabase-ca.crt`.
3. In a regular PowerShell terminal at the repository root, run `& .\database\supabase\Invoke-Migration.ps1`. It executes all four files with `psql -X -v ON_ERROR_STOP=1 --single-transaction` using the shared session pooler and `sslmode=verify-full`. Enter the Supabase database password at psql's prompt, without putting it in source, the connection URI, or command history. The SQL includes `COPY FROM stdin` and should be run through psql.
4. If the migration is successful, provision fresh runtime passwords and enable the two login roles, create a new demo root administrator and signing key, and configure the backend's database connections and server-only environment variables.
5. Validate login and session creation, RBAC, signed operations, station maps, wallet and financial invariants, and demo data. Deploy the public UI only after the application checks pass.

The schema and reference-data migration succeeded on the live Supabase project on December 29, 2026. The local migration transcript recorded successful COPY counts and the final validation block. Both raw archives remain intact. The next step is runtime account and demo identity provisioning with [Invoke-ProvisionDemo.ps1](Invoke-ProvisionDemo.ps1), followed by the [Vercel deployment](../../docs/VERCEL_DEMO_DEPLOYMENT.md).

## Official references

- [Postgres migration to Supabase](https://supabase.com/kb/guides/migrate-from-postgres)
- [Postgres connection modes and SSL](https://supabase.com/docs/guides/database/connecting-to-postgres)
- [Disabling the Data API](https://supabase.com/docs/guides/api/securing-your-api)
- [PostGIS extension](https://supabase.com/docs/guides/database/extensions/postgis)
