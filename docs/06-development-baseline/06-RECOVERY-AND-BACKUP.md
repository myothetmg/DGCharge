# DGCharge Recovery and Backup

Version: 1.0
Baseline date: 2026-12-26

## Recovery Root

    D:\DGCharge-Recovery

## Recovery Inventory

### Initial Consolidation

    consolidation-20261226-182047

Contains initial database archives and project recovery files.

### Permanent Integration

    stage0306-20261226-190128323

Contains pre-integration recovery artifacts.

### Verified Database Backup

    stage0405-20261226-193057635

Database archive:

    database.dump

SHA-256:

    3B09FEE56F3095D2CE89C9F1A686B8A9B9E50FFA59E7212DDB004DDF85387DC4

A restore was completed and verified during Stage 04.
The temporary restore database was subsequently removed.

### Test Database Cleanup

    stage0501-20261226-201027986

Contains archives and cleanup records for fourteen removed
test and restore databases.

### Physical Cluster Archive

    stage0502-corrected-20261226-201657643

Contains archived physical data directories for the stopped
PostgreSQL clusters on ports 55432 and 55434.

Both clusters reported an in-production control state
while stopped. Clean shutdown was not established.

Physical file counts, total bytes and system identifiers
were verified. Crash recovery was not tested.

### Project File Cleanup

    stage0503-corrected-20261226-202136525

Contains archive inventories, the archived build workspace,
cleanup manifests and development-closeout.json.

## Recovery Policy

- Preserve all recovery directories.
- Restrict access to backup files.
- Never commit credentials or database dumps to Git.
- Verify archive hashes before recovery.
- Treat pg_restore --list as readability verification,
  not proof of a successful full restore.
- Do not restore over the active database without an
  approved recovery procedure.
- Do not restart archived clusters casually.
- Keep an additional independent backup for disk failure.

## Outstanding Recovery Work

- Verify archive ACLs.
- Establish off-device backup storage.
- Establish canonical migration history.
- Define production recovery objectives and retention.
