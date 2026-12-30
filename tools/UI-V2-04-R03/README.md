# UI-V2-04-R03 — Profile redesign

Run INSTALL.ps1 with Expo stopped. Source drift checks compare against UI-V2-04 profile and UI-V2-03-R02 home. Backup and automatic rollback on TypeScript failure. Manual rollback: ROLLBACK.ps1 -Backup <backup path>.

Profile summary, compact settings rows, separate in-tab views for name, vehicles, details, forms, language and appearance. Existing API paths and role checks retained. Home vehicle shortcuts open vehicle views. Fleet company name uses existing driver/home endpoint. Wallet and history menus omitted until integration. No new dependencies; simple text glyphs and view-drawn avatar rather than icon library. Subviews use local state, not separate router routes. Native back handled; browser history does not track subviews. Full TypeScript and runtime validation pending on target machine.
