# UI-V2-03-R02

Home header refresh and logout confirmation, compact individual-only add shortcut, vehicle detail preview in Profile, dependency-free outline car icon, native RefreshControl. Existing logout and authorization retained. Home radius unchanged. No backend/database/dependency changes. No notification placeholder added.

Stop Expo, extract to tools, run INSTALL.ps1. Exact source preflight, backup, local TypeScript check and rollback on failure. ROLLBACK.ps1 -Backup <backup path>.

Runtime checks: refresh home and station data, add shortcut, vehicle detail, fleet read-only, cancel logout, confirm logout, native pull-to-refresh. Native GPS and LAN access remain pending.
