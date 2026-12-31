# DGCharge

DGCharge includes a NestJS API, a web administration portal, and an Expo driver app. The API and portal use Node.js 24.

## Run the API and admin portal with Docker

From the repository root, use Docker with Linux containers and Compose v2. The setup script uses Node.js 24.7 or newer to generate a local `.env.docker` with fresh secrets. Run it once per checkout.

```sh
node scripts/configure-docker.cjs
docker compose --env-file .env.docker up --build -d --wait
```

Open [the admin portal](http://127.0.0.1:3000/) or check [database health](http://127.0.0.1:3000/api/v1/health/database). Set `DGCHARGE_PORT` in `.env.docker` if port 3000 is occupied and use that port in both URLs. The Compose stack is for local development and publishes only the app on loopback. The native Expo driver app uses its own workflow in [apps/driver-mobile/README.md](apps/driver-mobile/README.md).

On first start, PostgreSQL 18 and PostGIS initialize a named volume from the tracked backup's schema and selected role, permission, and OCPP protocol reference tables. Sign in as `admin@dgcharge.local` using `DGCHARGE_ADMIN_PASSWORD` from `.env.docker`. The account, database passwords, and signing key are set when the volume is initialized, so keep `.env.docker` with that volume. Run `docker compose --env-file .env.docker down` to stop the stack and preserve its data.

Set `DGCHARGE_DB_ARCHIVE` to use a different PostgreSQL custom-format backup. Set `DGCHARGE_DB_RESTORE_DATA=true` to restore its application data as well as its schema. Compose reads the archive when it initializes a new database volume. Use a separate Compose project and a free port to restore another backup alongside an existing stack. Restored accounts retain their passwords. If the backup already contains `admin@dgcharge.local`, set `DGCHARGE_ADMIN_EMAIL` to a different address to create a separate local administrator at initialization. The local signing key and generated admin password come from `.env.docker`.

See the [OCPP simulator instructions](tools/M07-Simulator/README.md#docker) for the smoke test and its database prerequisites.
