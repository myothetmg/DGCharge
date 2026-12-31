# UI-V2-03-R01

Home-only 10 km Haversine filter from browser GPS. Requests location on mount; no pins or map until valid GPS. Retry/recenter requests fresh location (browser cache up to 60 seconds). Missing coordinates excluded. Selected station shows straight-line distance. Stations tab unchanged. Native GPS not implemented. No database/backend/dependency changes. Stop Expo, run INSTALL.ps1; installer checks exact prior source and rolls back on typecheck failure. ROLLBACK.ps1 -Backup <backup path>. Local runtime pending.
