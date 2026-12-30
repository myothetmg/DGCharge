# DM06-R02 — Direct Home station navigation

Requires DM06-THEME Home source. DM06-R01 Stations source remains unchanged. Home map pins navigate directly to existing /stations with stationId; preview and selection state removed. 10 km filtering unchanged. Stop Expo, run INSTALL.ps1. Source drift guard, backup and local mobile typecheck; automatic rollback on validation failure. Runtime not tested. Back action retains existing Stations behavior. Manual rollback: ROLLBACK.ps1 -Backup <backup path>.
