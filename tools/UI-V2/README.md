# DGCharge UI V2 — Phase 1

Presentation-only update for the verified DM05 baseline. Five files: phone-first login wordmark, shared color tokens, bottom tabs, home quick actions, station view switch and collapsible filters. Existing authentication and API calls are preserved. Profile receives shared colors only; its write logic is unchanged. No database, backend or dependency changes.

Stop Expo, extract ZIP to D:\Projects\DGCharge\tools, run UI-V2\INSTALL.ps1. Exact source comparison (ignoring BOM and line endings) prevents overwriting local changes. Installer backs up files and restores them if TypeScript fails. Manual rollback: `& .\tools\UI-V2\ROLLBACK.ps1 -Backup '<printed backup path>'`.

Validate login, home navigation, station search, filters, pin selection, external map, language and profile. Syntax checked with TypeScript transpileModule; full typecheck and runtime require local project. Map is still coordinate plot, not embedded street map. Native GPS, station details, splash artwork, station photos, new profile layout and actual QR scanner are not implemented by this package. No new map provider selected. The mockup is a visual target, not a screenshot of this package.
