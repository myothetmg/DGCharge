#!/bin/sh
set -eu

psql -X --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --set ON_ERROR_STOP=1 <<'SQL'
\getenv app_password DB_PASSWORD
\getenv auth_password AUTH_DB_PASSWORD
\getenv ocpp_password OCPP_DB_PASSWORD
CREATE ROLE dgcharge_app LOGIN PASSWORD :'app_password';
CREATE ROLE dgcharge_auth_service NOLOGIN;
CREATE ROLE dgcharge_auth_login LOGIN PASSWORD :'auth_password' IN ROLE dgcharge_auth_service;
CREATE ROLE dgcharge_ocpp_login LOGIN PASSWORD :'ocpp_password';
CREATE ROLE dgcharge_iam_owner NOLOGIN;
CREATE ROLE dgcharge_inventory_owner NOLOGIN;
CREATE ROLE dgcharge_ledger_owner NOLOGIN;
CREATE ROLE dgcharge_ocpp_owner NOLOGIN;
CREATE ROLE dgcharge_payment_owner NOLOGIN;
CREATE ROLE dgcharge_revenue_owner NOLOGIN;
CREATE ROLE dgcharge_wallet_owner NOLOGIN;
SQL

restore() {
  pg_restore --exit-on-error --single-transaction \
    --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" "$@" /baseline/dgcharge.dump
}

case "$DGCHARGE_DB_RESTORE_DATA" in
  true)
    restore
    ;;
  false)
    restore --section=pre-data
    pg_restore --list /baseline/dgcharge.dump | awk '
      / TABLE DATA public (roles|permissions|role_permissions|role_account_types|ocpp_protocol_versions) / { print }
    ' > /tmp/dgcharge-reference.list
    restore --data-only --use-list=/tmp/dgcharge-reference.list
    restore --section=post-data
    ;;
  *)
    echo 'DGCHARGE_DB_RESTORE_DATA must be true or false' >&2
    exit 1
    ;;
esac

psql -X --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --set ON_ERROR_STOP=1 <<'SQL'
\getenv signing_key IAM_SIGNING_KEY_HEX
INSERT INTO dg_financial_private.signing_key (singleton, secret)
VALUES (true, decode(:'signing_key', 'hex'))
ON CONFLICT (singleton) DO UPDATE SET secret = EXCLUDED.secret;
SQL

if [ -n "$DGCHARGE_ADMIN_HASH_B64" ]; then
  psql -X --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --set ON_ERROR_STOP=1 \
    --file /baseline/seed-admin.sql
fi

touch "$PGDATA/.dgcharge-initialized"
