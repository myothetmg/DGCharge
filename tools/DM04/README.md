# DM04 read-only increment

Stop API and Expo; extract to tools and run INSTALL.ps1. Exact source preflight, backups, API build and mobile typecheck. Rollback: ROLLBACK.ps1 -Backup <printed path>. Restart existing launchers.

GET /driver/profile and /driver/vehicles reuse driver authentication. Vehicle list reuses home query (active vehicles, max 20, and existing fleet ownership checks); it also depends on the other home queries. Profile uses session profile. Logout moved to Profile; home quick actions moved below wallet. No DB or dependency changes.

Deferred: profile writes, vehicle CRUD, audit and write grants, full pagination, password changes. No local compilation/runtime performed in authoring environment. Test both driver types, profile, vehicle labels, language/theme, logout and home navigation.
