# Batch 01B — User, Role & Access

Uses existing signed IAM mutations and adds root-only GET role assignment and role permission endpoints. No schema changes. Staff creation supports existing five staff roles. User identity edits limited to full name. Hard delete disabled. Permission grants use UUIDs from Permissions page. User role removal via View roles. English forms; Myanmar page titles only. Multi-tab synchronization deferred.

## Acceptance
- Build API and admin; restart API.
- Root: list/search users, view roles and permissions, inspect assignments.
- Create disposable staff and role, verify status changes, overrides, session revocation and audit; clean up by deactivation.
- Verify non-root access denied and self/root protection enforced.
- Verify F5 and logout; multi-tab remains separate.

