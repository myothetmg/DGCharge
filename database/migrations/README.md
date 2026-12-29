# DGCharge Permanent Migration History

The consolidated database baseline is recorded in:

    ../baseline/000-consolidated-schema.sql

Future incremental migrations should use ordered filenames:

    001_description.sql
    002_description.sql
    003_description.sql

## Migration Requirements

- Review database identity before execution.
- Create a recovery backup before applying changes.
- Use transactions where supported.
- Preserve financial and security invariants.
- Record migration checksums and execution results.
- Never modify a previously applied migration silently.

Historical SQL scripts and migration candidates remain
preserved separately.

The complete historical migration chain has not yet been
reconstructed or independently replay-tested.