# DGCharge M07-05 — Standalone monitoring simulator

## Docker

Generate `.env.docker` from the repository root as described in the [Docker setup](../../README.md#run-the-api-and-admin-portal-with-docker). Use `DG_Database_1.sql` if you have that backup. It is a PostgreSQL custom-format archive containing the gateway functions and permissions. The tracked default backup predates these functions. The gateway needs the following functions in `public`:

- `dg_ocpp_gateway_auth_lookup`
- `dg_ocpp_connection_open`, `dg_ocpp_connection_close`, `dg_ocpp_connection_touch`, `dg_ocpp_connection_recover`, and `dg_ocpp_connection_authorize`
- `dg_ocpp_boot_authorized`, `dg_ocpp_status_authorized`, and `dg_ocpp_heartbeat_authorized`

On the tracked backup alone, the gateway returns HTTP 503 during the WebSocket handshake. The database log reports that `dg_ocpp_gateway_auth_lookup` is missing.

Start a separate Compose project on port 3301 to use the newer archive with a fresh database volume. From the repository root in PowerShell:

```powershell
$env:DGCHARGE_DB_ARCHIVE = './DG_Database_1.sql'
$env:DGCHARGE_PORT = '3301'
$env:OCPP_GATEWAY_ENABLED = 'true'
$env:OCPP_SIMULATOR_ENABLED = 'true'
docker compose --env-file .env.docker -p dgcharge-ocpp up --build -d --wait
```

Provision a dedicated simulator charger with an active credential, matching protocol, and enabled connector. Run the simulator inside the app container so its WebSocket connection uses the gateway's required loopback interface:

```powershell
$password = Read-Host 'Simulator charger password' -MaskInput
$password | docker compose --env-file .env.docker -p dgcharge-ocpp exec -T app sh -c 'exec node tools/M07-Simulator/simulator.cjs /app your-simulator-id ocpp1.6 "$PORT" 1 1 --once'
Remove-Variable password
```

For OCPP 2.0.1, use a separate simulator identity, `ocpp2.0.1`, and its EVSE and connector numbers. The last two numbers are the EVSE and connector, respectively. `--once` exits after one successful heartbeat. Expect `CONNECTED`, `BOOT_ACCEPTED=true`, `STATUS_ACCEPTED=true`, and `HEARTBEAT_PASS`. Omit `--once` to continue sending heartbeats until stopped. The simulator reports the connector as `Available`. Use dedicated test connectors.

## Standalone PowerShell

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
