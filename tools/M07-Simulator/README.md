# DGCharge M07-05 — Standalone monitoring simulator

Development only. Extract outside the project or into a new tools directory. No installation or database migration required. Uses the existing API project's ws dependency. No credentials are stored by this package.

Prerequisites: existing simulator-classified charger with valid credential and matching protocol; correct EVSE/connector mapping; API running on loopback with OCPP_GATEWAY_ENABLED=true and OCPP_SIMULATOR_ENABLED=true. Restart the API through the existing controlled deployment workflow to activate the M07-04 build. This package does not change flags or restart the API. Basic authentication assumes charger identity as username; verify against the existing gateway authentication contract if rejected. Never use physical charger credentials.

Run in PowerShell from the extracted directory:

```powershell
.\START-SIMULATOR.ps1 -Identity '<existing simulator identity>' -Protocol ocpp1.6 -Connector 1
.\START-SIMULATOR.ps1 -Identity '<different existing simulator identity>' -Protocol ocpp2.0.1 -Evse 1 -Connector 1
```

Use separate terminals. Enter the existing password at the masked prompt. Stop with Ctrl+C. Expected: CONNECTED, BOOT_ACCEPTED=true, STATUS_ACCEPTED=true, HEARTBEAT_PASS timestamp. The simulator reports Available: use only dedicated idle test connectors. Normal gateway persistence may update connection, heartbeat and connector status records. No charging sessions or financial transactions are intentionally created.

Rollback: stop simulator, remove extracted files. Historical gateway records are not deleted. No source, environment, or dependency modifications are made by the package.

Validation: Node syntax check only in authoring environment; PowerShell and live gateway integration not tested. No transaction or remote command support. M07 remains incomplete. Existing DG-AUTH-001 remains unresolved.
