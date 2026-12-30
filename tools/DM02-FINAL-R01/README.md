# DM02-FINAL-R01 — Unified Authentication UI

Reuses the installed DM02-FINAL dynamic login component and renders it directly at the existing welcome entry. Both route names remain compatible; no separate welcome screen or extra tap. Adds branded hero, theme-aware styling, bilingual guidance and reset back navigation. Existing identify, OTP, password and session contracts are unchanged. No database, backend, environment or dependency changes.

Stop Expo, run INSTALL.ps1 from PowerShell. Source drift checks compare both files against the DM02-FINAL payload. Backup is created before replacement; typecheck failure restores both files. Run VALIDATE.ps1 independently for TypeScript. To undo, stop Expo and run ROLLBACK.ps1 -BackupPath with the exact installer backup path.

Restart Expo with existing API base URL and --clear. Verify initial phone field, fixed +95, active individual/fleet login, logout, reset back, language toggle and registration/activation with authorized test accounts. OTP completion returns to password sign-in as in DM02-FINAL. Native runtime and live SMS remain unverified. This package was inspected against the previous payload but not compiled in the target environment.
