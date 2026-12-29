# DGCharge Consolidated Database Baseline

This directory contains the consolidated schema snapshot
of the actual DGCharge development database.

The snapshot is schema-only and is not an incremental
migration.

Do not execute it against the existing DGCharge database.

The snapshot preserves ownership and permission definitions.
Database roles and required initialization data must be
provisioned separately when reconstructing an environment.

Review function definitions and other schema objects for
embedded sensitive information before committing the snapshot.

The snapshot has not been independently restore-tested.