# DGCharge Module 06 — RC5.4 Final

Development release, 2026-12-24. Requires RC5.3 and its database migration.

## Scope
# DGCharge RC5.4 — Draft verification package
Not approved for main deployment. Apply SQL only to isolated restored database with API stopped. Migration is one-time, not rerunnable. Source files are based on RC5.3 verified archive. Preserve installed RC5.3 tests. No dependency changes. Four GET endpoints under /api/v1/imports/history: list, :id, :id/records, :id/audit. Manager scope uses current assignments; unauthorized detail returns 404. List filters type, fleet_id, actor_id, from/to UTC (exclusive to), page/limit. Pagination currently in data envelope. Audit metadata only, no snapshots or credentials. Transaction-local batch ID and deferred foreign key correlate new audit inserts; old batches have no correlation. Verify actual audit privileges, rollback, replay, concurrent scope, pagination, and old batch backfill. No failed import history. Compile and live tests not executed here. Existing mock tests may require adaptation to additional transaction query. Audit list bounded by import batch size and service audit behavior, not separately paginated. Do not deploy main until acceptance.


## Verification evidence (user-run Windows isolated environment)
- TypeScript build and 61/61 automated tests passed after restoring original HTTP handler.
- All five import types, manager actor tracking, cross-fleet denial, permission/scope revocation, legacy backfill, atomic rollback, four concurrent identical commits and transaction-local context checks passed.
- Final test DB: 4 fleets, 8 drivers, 17 vehicles, 6 assignments (5 active), 54 permissions, 9 commits, 16 audit links. One synthetic legacy batch has no audit links. Zero orphan links, incorrect actors, incorrect new-batch audit counts or temporary overrides.
- No diagnostic marker in restored HTTP source or compiled handler per user output.

## Deployment
Stop API before installation. Back up database and verify restore. Run installer against RC5.3 project; it checks source hashes and unchanged baseline files, backs up replaced files and builds/tests. It does not apply SQL. Apply database/module06-rc5_4.sql once as postgres with ON_ERROR_STOP=1 to dgcharge. Restart API and smoke-test health, database health and authenticated history. Never import isolated test data into main DB. If migration fails, keep API stopped and restore prior source from installer backup; migration is transactional. If migration succeeds but smoke fails, coordinate database and source rollback using predeployment backup (avoid losing subsequent writes).

## Limitations
Final packaging checked here; Windows installer and post-cleanup runtime restart not yet executed. No high-volume load test, physical pooled connection trace, or ordinary CRUD concurrency guarantee. Legacy audit links not reconstructed. History list count fallback can observe different snapshots; strict calendar date validation and audit pagination deferred. Fleet history retains fleet UUID without FK by design. Node 24 LTS alignment and production integrations remain pending. This is a development baseline, not production certification.
