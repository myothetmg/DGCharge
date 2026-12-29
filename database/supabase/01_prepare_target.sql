-- Execute as the migration administrator on a new, empty Supabase database.
-- Run all migration files in one psql transaction, with ON_ERROR_STOP enabled.
DO $$
BEGIN
    IF current_database() <> 'postgres' OR current_user <> 'postgres' THEN
        RAISE EXCEPTION 'Expected the Supabase postgres migration connection';
    END IF;
    IF to_regclass('public.users') IS NOT NULL OR
       to_regnamespace('dg_financial_private') IS NOT NULL THEN
        RAISE EXCEPTION 'DGCharge objects already exist; inspect the target before restoring';
    END IF;
END $$;


CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;

DO $$
BEGIN
    IF (SELECT count(*) FROM pg_extension AS e
        JOIN pg_namespace AS n ON n.oid = e.extnamespace
        WHERE e.extname IN ('btree_gist', 'pgcrypto', 'postgis')
        AND n.nspname = 'extensions') <> 3 THEN
        RAISE EXCEPTION 'Expected all three extensions in the extensions schema';
    END IF;
END $$;

-- Runtime login roles remain disabled until new passwords have been assigned.
CREATE ROLE dgcharge_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS INHERIT;
CREATE ROLE dgcharge_auth_login NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS INHERIT;
CREATE ROLE dgcharge_auth_service NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS INHERIT;
CREATE ROLE dgcharge_iam_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
CREATE ROLE dgcharge_inventory_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
CREATE ROLE dgcharge_ledger_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
CREATE ROLE dgcharge_payment_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
CREATE ROLE dgcharge_revenue_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
CREATE ROLE dgcharge_wallet_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;

GRANT dgcharge_auth_service TO dgcharge_auth_login;
GRANT CONNECT ON DATABASE postgres TO dgcharge_app, dgcharge_auth_login;
ALTER ROLE dgcharge_app SET search_path = public, extensions;
ALTER ROLE dgcharge_auth_login SET search_path = public, extensions;

-- The administrator must be able to transfer object ownership during restoration.
GRANT dgcharge_iam_owner, dgcharge_inventory_owner, dgcharge_ledger_owner,
      dgcharge_payment_owner, dgcharge_revenue_owner, dgcharge_wallet_owner TO postgres;
GRANT USAGE, CREATE ON SCHEMA public TO dgcharge_iam_owner, dgcharge_inventory_owner,
      dgcharge_ledger_owner, dgcharge_payment_owner, dgcharge_revenue_owner, dgcharge_wallet_owner;

-- Grant USAGE where needed for the qualified extension calls and spatial types.
DO $$
DECLARE role_name text;
BEGIN
    FOREACH role_name IN ARRAY ARRAY['dgcharge_app','dgcharge_auth_service','dgcharge_iam_owner',
        'dgcharge_inventory_owner','dgcharge_ledger_owner','dgcharge_payment_owner',
        'dgcharge_revenue_owner','dgcharge_wallet_owner'] LOOP
        IF NOT has_schema_privilege(role_name, 'extensions', 'USAGE') THEN
            EXECUTE format('GRANT USAGE ON SCHEMA extensions TO %I', role_name);
        END IF;
    END LOOP;
END $$;

-- Prevent platform API roles from receiving default grants on new app objects.
DO $$
DECLARE role_name text;
BEGIN
    FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
        IF EXISTS (SELECT FROM pg_roles WHERE rolname = role_name) THEN
            EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM %I', role_name);
            EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', role_name);
            EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', role_name);
            EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE ALL ON TABLES FROM %I', role_name);
            EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE ALL ON SEQUENCES FROM %I', role_name);
            EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE ALL ON FUNCTIONS FROM %I', role_name);
        END IF;
    END LOOP;
END $$;
