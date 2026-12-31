-- Demo Supabase OCPP gateway. Existing DGCharge gateway procedures and ACLs from DG_Database_2.sql.
-- Adapt the original current_database() guard to postgres and clear the import context
-- transaction-locally with set_config, as the hosted migration role cannot set it in a function header.
-- The restricted login starts disabled until its generated local credentials are provisioned.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '45s';
DO $$ BEGIN
 IF current_database() <> 'postgres' THEN RAISE EXCEPTION 'Demo database required'; END IF;
 IF EXISTS (SELECT FROM public.ocpp_connections) THEN RAISE EXCEPTION 'Existing connections require separate migration'; END IF;
END $$;
CREATE ROLE dgcharge_ocpp_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
CREATE ROLE dgcharge_ocpp_login NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
GRANT dgcharge_ocpp_owner TO postgres WITH SET TRUE;
GRANT CREATE, USAGE ON SCHEMA public TO dgcharge_ocpp_owner;
GRANT USAGE ON SCHEMA public TO dgcharge_ocpp_login;
GRANT CONNECT ON DATABASE postgres TO dgcharge_ocpp_login;
ALTER TABLE public.ocpp_chargers ADD COLUMN last_heartbeat_at timestamp with time zone;
ALTER TABLE public.ocpp_connections ADD COLUMN credential_id uuid NOT NULL REFERENCES public.ocpp_charger_credentials(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX IF NOT EXISTS dg_ocpp_one_active_connection_idx ON public.ocpp_connections (ocpp_charger_id) WHERE disconnected_at IS NULL;
CREATE INDEX IF NOT EXISTS dg_ocpp_active_connection_lease_idx ON public.ocpp_connections (last_seen_at) WHERE disconnected_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS dg_ocpp_inbound_call_unique_idx ON public.ocpp_messages (connection_id, message_id) WHERE direction = 'inbound' AND message_type = 'CALL';
CREATE INDEX IF NOT EXISTS dg_charger_status_current_idx ON public.charger_status_history (charger_id, connection_id, reported_at DESC NULLS LAST, received_at DESC NULLS LAST, id DESC);
CREATE INDEX IF NOT EXISTS dg_connector_status_current_idx ON public.connector_status_history (connector_id, connection_id, reported_at DESC NULLS LAST, received_at DESC NULLS LAST, id DESC);

GRANT INSERT("timestamp") ON TABLE public.ocpp201_status_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(action) ON TABLE public.ocpp_messages TO dgcharge_ocpp_owner;
GRANT INSERT(booted_at) ON TABLE public.ocpp16_boot_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(charge_point_model) ON TABLE public.ocpp16_boot_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(charge_point_vendor) ON TABLE public.ocpp16_boot_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(charger_id) ON TABLE public.charger_status_history TO dgcharge_ocpp_owner;
GRANT INSERT(connected_at) ON TABLE public.ocpp_connections TO dgcharge_ocpp_owner;
GRANT INSERT(connection_id) ON TABLE public.charger_status_history TO dgcharge_ocpp_owner;
GRANT INSERT(connection_id) ON TABLE public.connector_status_history TO dgcharge_ocpp_owner;
GRANT INSERT(connection_id) ON TABLE public.ocpp_connections TO dgcharge_ocpp_owner;
GRANT INSERT(connection_id) ON TABLE public.ocpp_messages TO dgcharge_ocpp_owner;
GRANT INSERT(connection_status),UPDATE(connection_status) ON TABLE public.ocpp_connections TO dgcharge_ocpp_owner;
GRANT INSERT(connector_id) ON TABLE public.connector_status_history TO dgcharge_ocpp_owner;
GRANT INSERT(connector_id) ON TABLE public.ocpp16_status_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(connector_id) ON TABLE public.ocpp201_status_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(connector_status) ON TABLE public.ocpp16_status_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(connector_status) ON TABLE public.ocpp201_status_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(created_at) ON TABLE public.ocpp_connections TO dgcharge_ocpp_owner;
GRANT INSERT(credential_id) ON TABLE public.ocpp_connections TO dgcharge_ocpp_owner;
GRANT INSERT(direction) ON TABLE public.ocpp_messages TO dgcharge_ocpp_owner;
GRANT INSERT(error_code) ON TABLE public.charger_status_history TO dgcharge_ocpp_owner;
GRANT INSERT(error_code) ON TABLE public.connector_status_history TO dgcharge_ocpp_owner;
GRANT INSERT(error_code) ON TABLE public.ocpp16_status_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(evse_id) ON TABLE public.ocpp201_status_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(firmware_version) ON TABLE public.ocpp16_boot_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(id) ON TABLE public.charger_status_history TO dgcharge_ocpp_owner;
GRANT INSERT(id) ON TABLE public.connector_status_history TO dgcharge_ocpp_owner;
GRANT INSERT(id) ON TABLE public.ocpp_connections TO dgcharge_ocpp_owner;
GRANT INSERT(id) ON TABLE public.ocpp_messages TO dgcharge_ocpp_owner;
GRANT INSERT(id) ON TABLE public.ocpp16_boot_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(id) ON TABLE public.ocpp16_heartbeats TO dgcharge_ocpp_owner;
GRANT INSERT(id) ON TABLE public.ocpp16_status_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(id) ON TABLE public.ocpp201_status_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(info) ON TABLE public.charger_status_history TO dgcharge_ocpp_owner;
GRANT INSERT(info) ON TABLE public.ocpp16_status_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(interval_seconds) ON TABLE public.ocpp16_boot_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(last_seen_at),UPDATE(last_seen_at) ON TABLE public.ocpp_connections TO dgcharge_ocpp_owner;
GRANT INSERT(message_id) ON TABLE public.ocpp_messages TO dgcharge_ocpp_owner;
GRANT INSERT(message_type) ON TABLE public.ocpp_messages TO dgcharge_ocpp_owner;
GRANT INSERT(ocpp_charger_id) ON TABLE public.ocpp_connections TO dgcharge_ocpp_owner;
GRANT INSERT(ocpp_charger_id) ON TABLE public.ocpp_messages TO dgcharge_ocpp_owner;
GRANT INSERT(ocpp_charger_id) ON TABLE public.ocpp16_boot_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(ocpp_charger_id) ON TABLE public.ocpp16_heartbeats TO dgcharge_ocpp_owner;
GRANT INSERT(ocpp_charger_id) ON TABLE public.ocpp16_status_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(ocpp_charger_id) ON TABLE public.ocpp201_status_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(processed_at) ON TABLE public.ocpp_messages TO dgcharge_ocpp_owner;
GRANT INSERT(processing_status) ON TABLE public.ocpp_messages TO dgcharge_ocpp_owner;
GRANT INSERT(protocol_version) ON TABLE public.ocpp_messages TO dgcharge_ocpp_owner;
GRANT INSERT(received_at) ON TABLE public.charger_status_history TO dgcharge_ocpp_owner;
GRANT INSERT(received_at) ON TABLE public.connector_status_history TO dgcharge_ocpp_owner;
GRANT INSERT(received_at) ON TABLE public.ocpp_messages TO dgcharge_ocpp_owner;
GRANT INSERT(received_at) ON TABLE public.ocpp16_heartbeats TO dgcharge_ocpp_owner;
GRANT INSERT(received_at) ON TABLE public.ocpp16_status_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(received_at) ON TABLE public.ocpp201_status_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(registration_status) ON TABLE public.ocpp16_boot_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(remote_address) ON TABLE public.ocpp_connections TO dgcharge_ocpp_owner;
GRANT INSERT(reported_at) ON TABLE public.charger_status_history TO dgcharge_ocpp_owner;
GRANT INSERT(reported_at) ON TABLE public.connector_status_history TO dgcharge_ocpp_owner;
GRANT INSERT(serial_number) ON TABLE public.ocpp16_boot_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(server_timestamp) ON TABLE public.ocpp16_heartbeats TO dgcharge_ocpp_owner;
GRANT INSERT(source_protocol) ON TABLE public.charger_status_history TO dgcharge_ocpp_owner;
GRANT INSERT(source_protocol) ON TABLE public.connector_status_history TO dgcharge_ocpp_owner;
GRANT INSERT(status_timestamp) ON TABLE public.ocpp16_status_notifications TO dgcharge_ocpp_owner;
GRANT INSERT(status) ON TABLE public.charger_status_history TO dgcharge_ocpp_owner;
GRANT INSERT(status) ON TABLE public.connector_status_history TO dgcharge_ocpp_owner;
GRANT SELECT ON TABLE public.ocpp_connections TO dgcharge_ocpp_owner;
GRANT SELECT(charger_id) ON TABLE public.connectors TO dgcharge_ocpp_owner;
GRANT SELECT(charger_id) ON TABLE public.evse_connector_mappings TO dgcharge_ocpp_owner;
GRANT SELECT(charger_id) ON TABLE public.evses TO dgcharge_ocpp_owner;
GRANT SELECT(charger_id) ON TABLE public.ocpp_chargers TO dgcharge_ocpp_owner;
GRANT SELECT(connection_status),UPDATE(connection_status) ON TABLE public.ocpp_chargers TO dgcharge_ocpp_owner;
GRANT SELECT(connector_id) ON TABLE public.evse_connector_mappings TO dgcharge_ocpp_owner;
GRANT SELECT(connector_number) ON TABLE public.connectors TO dgcharge_ocpp_owner;
GRANT SELECT(credential_version) ON TABLE public.ocpp_charger_credentials TO dgcharge_ocpp_owner;
GRANT SELECT(deleted_at) ON TABLE public.chargers TO dgcharge_ocpp_owner;
GRANT SELECT(deleted_at) ON TABLE public.stations TO dgcharge_ocpp_owner;
GRANT SELECT(device_type) ON TABLE public.ocpp_chargers TO dgcharge_ocpp_owner;
GRANT SELECT(evse_connector_number) ON TABLE public.evse_connector_mappings TO dgcharge_ocpp_owner;
GRANT SELECT(evse_id) ON TABLE public.evse_connector_mappings TO dgcharge_ocpp_owner;
GRANT SELECT(evse_number) ON TABLE public.evses TO dgcharge_ocpp_owner;
GRANT SELECT(id) ON TABLE public.chargers TO dgcharge_ocpp_owner;
GRANT SELECT(id) ON TABLE public.connectors TO dgcharge_ocpp_owner;
GRANT SELECT(id) ON TABLE public.evses TO dgcharge_ocpp_owner;
GRANT SELECT(id) ON TABLE public.ocpp_charger_credentials TO dgcharge_ocpp_owner;
GRANT SELECT(id) ON TABLE public.ocpp_chargers TO dgcharge_ocpp_owner;
GRANT SELECT(id) ON TABLE public.ocpp_protocol_versions TO dgcharge_ocpp_owner;
GRANT SELECT(id) ON TABLE public.stations TO dgcharge_ocpp_owner;
GRANT SELECT(identity) ON TABLE public.ocpp_chargers TO dgcharge_ocpp_owner;
GRANT SELECT(is_enabled) ON TABLE public.ocpp_protocol_versions TO dgcharge_ocpp_owner;
GRANT SELECT(manual_status) ON TABLE public.chargers TO dgcharge_ocpp_owner;
GRANT SELECT(ocpp_charger_id) ON TABLE public.ocpp_charger_credentials TO dgcharge_ocpp_owner;
GRANT SELECT(ocpp_connector_id) ON TABLE public.connectors TO dgcharge_ocpp_owner;
GRANT SELECT(ocpp_version) ON TABLE public.chargers TO dgcharge_ocpp_owner;
GRANT SELECT(password_hash) ON TABLE public.ocpp_charger_credentials TO dgcharge_ocpp_owner;
GRANT SELECT(protocol_code) ON TABLE public.ocpp_protocol_versions TO dgcharge_ocpp_owner;
GRANT SELECT(protocol_version_id) ON TABLE public.ocpp_chargers TO dgcharge_ocpp_owner;
GRANT SELECT(registration_status),UPDATE(registration_status) ON TABLE public.ocpp_chargers TO dgcharge_ocpp_owner;
GRANT SELECT(revoked_at) ON TABLE public.ocpp_charger_credentials TO dgcharge_ocpp_owner;
GRANT SELECT(station_id) ON TABLE public.chargers TO dgcharge_ocpp_owner;
GRANT SELECT(status) ON TABLE public.stations TO dgcharge_ocpp_owner;
GRANT UPDATE(booted_at) ON TABLE public.ocpp_connections TO dgcharge_ocpp_owner;
GRANT UPDATE(disconnect_reason) ON TABLE public.ocpp_connections TO dgcharge_ocpp_owner;
GRANT UPDATE(disconnected_at) ON TABLE public.ocpp_connections TO dgcharge_ocpp_owner;
GRANT UPDATE(last_connected_at) ON TABLE public.ocpp_chargers TO dgcharge_ocpp_owner;
GRANT UPDATE(last_disconnected_at) ON TABLE public.ocpp_chargers TO dgcharge_ocpp_owner;
GRANT UPDATE(last_heartbeat_at) ON TABLE public.ocpp_chargers TO dgcharge_ocpp_owner;
GRANT UPDATE(last_heartbeat_at) ON TABLE public.ocpp_connections TO dgcharge_ocpp_owner;
GRANT UPDATE(updated_at) ON TABLE public.ocpp_chargers TO dgcharge_ocpp_owner;
GRANT USAGE ON SCHEMA public TO dgcharge_ocpp_owner;

CREATE FUNCTION public.dg_ocpp_gateway_auth_lookup(p_identity text, p_protocol text, p_secure_transport boolean) RETURNS TABLE(ocpp_charger_id uuid, charger_id uuid, credential_id uuid, credential_version integer, password_hash text, device_type text, protocol_version text, manual_status text, station_status text)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $_$
BEGIN
    PERFORM pg_catalog.set_config('dgcharge.import_batch', '', true);

    IF session_user <> 'dgcharge_ocpp_login' THEN
        RAISE EXCEPTION 'Gateway access required'
            USING ERRCODE = '42501';
    END IF;

    IF current_database() <> 'postgres' THEN
        RAISE EXCEPTION 'Unexpected database'
            USING ERRCODE = '42501';
    END IF;

    IF p_identity IS NULL
       OR length(p_identity) NOT BETWEEN 1 AND 150
       OR p_identity !~ '^[A-Za-z0-9._~-]+$'
       OR p_identity IN ('.', '..')
       OR p_protocol IS NULL
       OR p_protocol NOT IN ('ocpp1.6', 'ocpp2.0.1')
       OR p_secure_transport IS NULL
    THEN
        RETURN;
    END IF;

    RETURN QUERY

    SELECT
        o.id,
        c.id,
        cr.id,
        cr.credential_version,
        cr.password_hash,
        o.device_type::text,
        p.protocol_code::text,
        c.manual_status::text,
        s.status::text

    FROM public.ocpp_chargers o

    JOIN public.chargers c
        ON c.id = o.charger_id

    JOIN public.stations s
        ON s.id = c.station_id

    JOIN public.ocpp_protocol_versions p
        ON p.id = o.protocol_version_id

    JOIN public.ocpp_charger_credentials cr
        ON cr.ocpp_charger_id = o.id
       AND cr.revoked_at IS NULL

    WHERE o.identity = p_identity

      AND c.deleted_at IS NULL
      AND s.deleted_at IS NULL

      AND p.is_enabled IS TRUE

      AND p.protocol_code = CASE
          WHEN p_protocol = 'ocpp1.6'
              THEN '1.6J'
          ELSE '2.0.1'
      END

      AND c.ocpp_version = p.protocol_code

      AND (
          o.device_type = 'simulator'
          OR (
              o.device_type = 'physical'
              AND p_secure_transport IS TRUE
          )
      );

END;
$_$;

CREATE FUNCTION public.dg_ocpp_connection_close(p_connection uuid, p_reason text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$

DECLARE

    v_charger uuid;
    v_now timestamptz;

BEGIN
    PERFORM pg_catalog.set_config('dgcharge.import_batch', '', true);

    IF session_user <> 'dgcharge_ocpp_login'
       OR current_database() <> 'postgres'
    THEN
        RAISE EXCEPTION 'Gateway access required'
            USING ERRCODE = '42501';
    END IF;

    IF p_connection IS NULL
       OR p_reason IS NULL
       OR p_reason NOT IN (

           'socket_closed',
           'socket_error',
           'upgrade_failed',
           'heartbeat_timeout',
           'credential_revoked',
           'gateway_shutdown',
           'lease_expired',
           'protocol_error'

       )
    THEN

        RAISE EXCEPTION 'Invalid disconnect request'
            USING ERRCODE = '22023';

    END IF;

    SELECT ocpp_charger_id

    INTO v_charger

    FROM public.ocpp_connections

    WHERE id = p_connection;

    IF NOT FOUND THEN
        RETURN false;
    END IF;

    PERFORM pg_advisory_xact_lock(
        hashtextextended(
            'dgcharge:ocpp:' || v_charger::text,
            0
        )
    );

    v_now := clock_timestamp();

    UPDATE public.ocpp_connections

    SET connection_status = 'disconnected',

        disconnected_at = GREATEST(
            v_now,
            last_seen_at
        ),

        disconnect_reason = p_reason

    WHERE id = p_connection

      AND disconnected_at IS NULL

      AND (
          p_reason <> 'lease_expired'

          OR last_seen_at <=
              v_now - interval '120 seconds'
      );

    IF NOT FOUND THEN
        RETURN false;
    END IF;

    UPDATE public.ocpp_chargers

    SET connection_status = 'disconnected',

        registration_status = 'pending',

        last_disconnected_at = v_now,

        updated_at = v_now

    WHERE id = v_charger

      AND NOT EXISTS (

          SELECT 1

          FROM public.ocpp_connections

          WHERE ocpp_charger_id = v_charger

            AND disconnected_at IS NULL

      );

    RETURN true;

END

$$;

CREATE FUNCTION public.dg_ocpp_connection_open(p_charger uuid, p_credential uuid, p_connection uuid, p_identity text, p_protocol text, p_address inet) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$

DECLARE

    v_now timestamptz;
    v_valid boolean;

BEGIN
    PERFORM pg_catalog.set_config('dgcharge.import_batch', '', true);

    IF session_user <> 'dgcharge_ocpp_login'
       OR current_database() <> 'postgres'
    THEN
        RAISE EXCEPTION 'Gateway access required'
            USING ERRCODE = '42501';
    END IF;

    IF p_charger IS NULL
       OR p_credential IS NULL
       OR p_connection IS NULL
       OR p_identity IS NULL
       OR p_protocol IS NULL
       OR p_address IS NULL
       OR host(p_address) NOT IN (
           '127.0.0.1',
           '::1',
           '::ffff:127.0.0.1'
       )
    THEN
        RAISE EXCEPTION 'Invalid connection request'
            USING ERRCODE = '22023';
    END IF;

    PERFORM pg_advisory_xact_lock(
        hashtextextended(
            'dgcharge:ocpp:' || p_charger::text,
            0
        )
    );

    SELECT EXISTS (

        SELECT 1

        FROM public.dg_ocpp_gateway_auth_lookup(
            p_identity,
            p_protocol,
            false
        ) a

        WHERE a.ocpp_charger_id = p_charger

          AND a.credential_id = p_credential

          AND a.device_type = 'simulator'

    ) INTO v_valid;

    IF NOT v_valid THEN

        RAISE EXCEPTION 'Credential no longer valid'
            USING ERRCODE = '42501';

    END IF;

    IF EXISTS (

        SELECT 1

        FROM public.ocpp_connections

        WHERE ocpp_charger_id = p_charger

          AND disconnected_at IS NULL

    ) THEN

        RAISE EXCEPTION 'Active connection already exists'
            USING ERRCODE = '23505';

    END IF;

    v_now := clock_timestamp();

    INSERT INTO public.ocpp_connections (

        id,
        ocpp_charger_id,
        connection_id,
        credential_id,
        remote_address,
        connection_status,
        connected_at,
        last_seen_at,
        created_at

    )
    VALUES (

        p_connection,
        p_charger,
        p_connection::text,
        p_credential,
        p_address,
        'connected',
        v_now,
        v_now,
        v_now

    );

    UPDATE public.ocpp_chargers

    SET connection_status = 'connected',

        registration_status = 'pending',

        last_connected_at = v_now,

        last_heartbeat_at = NULL,

        updated_at = v_now

    WHERE id = p_charger;

    RETURN p_connection;

END

$$;

CREATE FUNCTION public.dg_ocpp_connection_touch(p_connection uuid) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$

DECLARE

    v_charger uuid;
    v_credential uuid;
    v_identity text;
    v_protocol text;
    v_valid boolean;
    v_now timestamptz;

BEGIN
    PERFORM pg_catalog.set_config('dgcharge.import_batch', '', true);

    IF session_user <> 'dgcharge_ocpp_login'
       OR current_database() <> 'postgres'
    THEN
        RAISE EXCEPTION 'Gateway access required'
            USING ERRCODE = '42501';
    END IF;

    SELECT ocpp_charger_id

    INTO v_charger

    FROM public.ocpp_connections

    WHERE id = p_connection

      AND disconnected_at IS NULL;

    IF NOT FOUND THEN
        RETURN false;
    END IF;

    PERFORM pg_advisory_xact_lock(
        hashtextextended(
            'dgcharge:ocpp:' || v_charger::text,
            0
        )
    );

    v_now := clock_timestamp();

    SELECT

        x.credential_id,

        o.identity,

        CASE p.protocol_code

            WHEN '1.6J' THEN 'ocpp1.6'

            WHEN '2.0.1' THEN 'ocpp2.0.1'

            ELSE NULL

        END

    INTO

        v_credential,

        v_identity,

        v_protocol

    FROM public.ocpp_connections x

    JOIN public.ocpp_chargers o
        ON o.id = x.ocpp_charger_id

    JOIN public.ocpp_protocol_versions p
        ON p.id = o.protocol_version_id

    WHERE x.id = p_connection

      AND x.disconnected_at IS NULL

      AND x.last_seen_at >
          v_now - interval '120 seconds';

    IF NOT FOUND THEN
        RETURN false;
    END IF;

    SELECT EXISTS (

        SELECT 1

        FROM public.dg_ocpp_gateway_auth_lookup(
            v_identity,
            v_protocol,
            false
        ) a

        WHERE a.ocpp_charger_id = v_charger

          AND a.credential_id = v_credential

          AND a.device_type = 'simulator'

    ) INTO v_valid;

    IF NOT v_valid THEN
        RETURN false;
    END IF;

    UPDATE public.ocpp_connections

    SET last_seen_at = GREATEST(
        last_seen_at,
        v_now
    )

    WHERE id = p_connection

      AND disconnected_at IS NULL;

    RETURN FOUND;

END

$$;

CREATE FUNCTION public.dg_ocpp_connection_recover() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$

DECLARE

    v_id uuid;
    v_count integer := 0;

BEGIN
    PERFORM pg_catalog.set_config('dgcharge.import_batch', '', true);

    IF session_user <> 'dgcharge_ocpp_login'
       OR current_database() <> 'postgres'
    THEN
        RAISE EXCEPTION 'Gateway access required'
            USING ERRCODE = '42501';
    END IF;

    FOR v_id IN

        SELECT id

        FROM public.ocpp_connections

        WHERE disconnected_at IS NULL

          AND last_seen_at <=
              statement_timestamp() - interval '120 seconds'

        ORDER BY ocpp_charger_id, id

        LIMIT 100

    LOOP

        IF public.dg_ocpp_connection_close(
            v_id,
            'lease_expired'
        ) THEN

            v_count := v_count + 1;

        END IF;

    END LOOP;

    RETURN v_count;

END

$$;

CREATE FUNCTION public.dg_ocpp_connection_authorize(p_connection uuid, p_charger uuid, p_credential uuid, p_credential_version integer, p_identity text, p_protocol text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $_$

DECLARE

    v_now timestamptz;

BEGIN
    PERFORM pg_catalog.set_config('dgcharge.import_batch', '', true);

    IF session_user <> 'dgcharge_ocpp_login'
       OR current_database() <> 'postgres'
    THEN

        RAISE EXCEPTION 'Gateway access required'
            USING ERRCODE = '42501';

    END IF;

    IF p_connection IS NULL
       OR p_charger IS NULL
       OR p_credential IS NULL
       OR p_credential_version IS NULL
       OR p_credential_version < 1
       OR p_identity IS NULL
       OR length(p_identity) NOT BETWEEN 1 AND 150
       OR p_identity !~ '^[A-Za-z0-9._~-]+$'
       OR p_identity IN ('.', '..')
       OR p_protocol IS NULL
       OR p_protocol NOT IN (
           'ocpp1.6',
           'ocpp2.0.1'
       )
    THEN

        RETURN false;

    END IF;

    -- Serialize authorization with existing
    -- connection lifecycle operations.

    PERFORM pg_advisory_xact_lock(
        hashtextextended(
            'dgcharge:ocpp:' || p_charger::text,
            0
        )
    );

    v_now := clock_timestamp();

    -- Validate the original authenticated connection.

    IF NOT EXISTS (

        SELECT 1

        FROM public.ocpp_connections x

        JOIN public.ocpp_chargers o
            ON o.id = x.ocpp_charger_id

        WHERE x.id = p_connection
          AND x.ocpp_charger_id = p_charger
          AND x.credential_id = p_credential
          AND x.connection_status = 'connected'
          AND x.disconnected_at IS NULL
          AND x.last_seen_at >
              v_now - interval '120 seconds'
          AND host(x.remote_address) IN (
              '127.0.0.1',
              '::1',
              '::ffff:127.0.0.1'
          )
          AND o.connection_status = 'connected'
          AND o.device_type = 'simulator'
          AND o.identity = p_identity

    ) THEN

        RETURN false;

    END IF;

    -- Revalidate the original credential version,
    -- charger identity and negotiated protocol.

    IF NOT EXISTS (

        SELECT 1

        FROM public.dg_ocpp_gateway_auth_lookup(
            p_identity,
            p_protocol,
            false
        ) a

        WHERE a.ocpp_charger_id = p_charger
          AND a.credential_id = p_credential
          AND a.credential_version =
              p_credential_version
          AND a.device_type = 'simulator'

    ) THEN

        RETURN false;

    END IF;

    -- Authorization alone does not extend the lease.
    -- Lifecycle touch and successful protocol
    -- persistence remain responsible for activity.

    RETURN true;

END

$_$;

CREATE FUNCTION public.dg_ocpp_boot_persist(p_connection uuid, p_identity text, p_protocol text, p_message_id text, p_vendor text, p_model text, p_firmware text, p_serial text) RETURNS timestamp with time zone
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$

DECLARE

    v_charger uuid;
    v_credential uuid;
    v_now timestamptz;
    v_protocol_code text;

BEGIN
    PERFORM pg_catalog.set_config('dgcharge.import_batch', '', true);

    IF session_user <> 'dgcharge_ocpp_login'
       OR current_database() <> 'postgres'
    THEN

        RAISE EXCEPTION 'Gateway access required'
            USING ERRCODE = '42501';

    END IF;

    IF p_connection IS NULL
       OR p_identity IS NULL
       OR length(p_identity) NOT BETWEEN 1 AND 150
       OR p_protocol IS NULL
       OR p_protocol NOT IN (
           'ocpp1.6',
           'ocpp2.0.1'
       )
       OR p_message_id IS NULL
       OR length(p_message_id) NOT BETWEEN 1 AND 36
       OR p_message_id ~ '[[:cntrl:]]'
       OR p_vendor IS NULL
       OR length(p_vendor) > (
           CASE
               WHEN p_protocol = 'ocpp1.6' THEN 20
               ELSE 50
           END
       )
       OR p_model IS NULL
       OR length(p_model) > 20
       OR length(p_firmware) > 50
       OR length(p_serial) > 25
    THEN

        RAISE EXCEPTION 'Invalid boot request'
            USING ERRCODE = '22023';

    END IF;

    -- Existing touch function acquires the charger
    -- advisory transaction lock and validates the lease.

    IF NOT public.dg_ocpp_connection_touch(
        p_connection
    ) THEN

        RAISE EXCEPTION 'Connection unavailable'
            USING ERRCODE = '42501';

    END IF;

    SELECT
        x.ocpp_charger_id,
        x.credential_id,
        GREATEST(
            clock_timestamp(),
            x.last_seen_at
        )
    INTO
        v_charger,
        v_credential,
        v_now
    FROM public.ocpp_connections x
    WHERE x.id = p_connection
      AND x.disconnected_at IS NULL
      AND x.connection_status = 'connected';

    IF NOT FOUND THEN

        RAISE EXCEPTION 'Active connection required'
            USING ERRCODE = '42501';

    END IF;

    -- Revalidate the authenticated identity and
    -- negotiated protocol supplied by the gateway.

    IF NOT EXISTS (

        SELECT 1
        FROM public.dg_ocpp_gateway_auth_lookup(
            p_identity,
            p_protocol,
            false
        ) a
        WHERE a.ocpp_charger_id = v_charger
          AND a.credential_id = v_credential
          AND a.device_type = 'simulator'

    ) THEN

        RAISE EXCEPTION 'Connection authorization failed'
            USING ERRCODE = '42501';

    END IF;

    v_protocol_code := CASE p_protocol
        WHEN 'ocpp1.6' THEN '1.6J'
        WHEN 'ocpp2.0.1' THEN '2.0.1'
    END;

    UPDATE public.ocpp_connections
    SET
        booted_at = v_now,
        last_seen_at = v_now,
        last_heartbeat_at = NULL
    WHERE id = p_connection
      AND disconnected_at IS NULL;

    IF NOT FOUND THEN

        RAISE EXCEPTION 'Connection update failed';

    END IF;

    UPDATE public.ocpp_chargers
    SET
        registration_status = 'accepted',
        last_heartbeat_at = NULL,
        updated_at = v_now
    WHERE id = v_charger
      AND connection_status = 'connected'
      AND device_type = 'simulator';

    IF NOT FOUND THEN

        RAISE EXCEPTION 'Registration update failed';

    END IF;

    IF p_protocol = 'ocpp1.6' THEN

        INSERT INTO public.ocpp16_boot_notifications (
            id,
            ocpp_charger_id,
            charge_point_vendor,
            charge_point_model,
            firmware_version,
            serial_number,
            registration_status,
            interval_seconds,
            booted_at
        )
        VALUES (
            gen_random_uuid(),
            v_charger,
            p_vendor,
            p_model,
            p_firmware,
            p_serial,
            'accepted',
            60,
            v_now
        );

    END IF;

    INSERT INTO public.ocpp_messages (
        id,
        ocpp_charger_id,
        connection_id,
        message_id,
        message_type,
        action,
        direction,
        protocol_version,
        processing_status,
        received_at,
        processed_at
    )
    VALUES (
        gen_random_uuid(),
        v_charger,
        p_connection,
        p_message_id,
        'CALL',
        'BootNotification',
        'inbound',
        v_protocol_code,
        'processed',
        v_now,
        v_now
    );

    RETURN v_now;

END

$$;

CREATE FUNCTION public.dg_ocpp_heartbeat_persist(p_connection uuid, p_identity text, p_protocol text, p_message_id text) RETURNS timestamp with time zone
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$

DECLARE

    v_charger uuid;
    v_credential uuid;
    v_now timestamptz;
    v_protocol_code text;

BEGIN
    PERFORM pg_catalog.set_config('dgcharge.import_batch', '', true);

    IF session_user <> 'dgcharge_ocpp_login'
       OR current_database() <> 'postgres'
    THEN

        RAISE EXCEPTION 'Gateway access required'
            USING ERRCODE = '42501';

    END IF;

    IF p_connection IS NULL
       OR p_identity IS NULL
       OR length(p_identity) NOT BETWEEN 1 AND 150
       OR p_protocol IS NULL
       OR p_protocol NOT IN (
           'ocpp1.6',
           'ocpp2.0.1'
       )
       OR p_message_id IS NULL
       OR length(p_message_id) NOT BETWEEN 1 AND 36
       OR p_message_id ~ '[[:cntrl:]]'
    THEN

        RAISE EXCEPTION 'Invalid heartbeat request'
            USING ERRCODE = '22023';

    END IF;

    IF NOT public.dg_ocpp_connection_touch(
        p_connection
    ) THEN

        RAISE EXCEPTION 'Connection unavailable'
            USING ERRCODE = '42501';

    END IF;

    SELECT
        x.ocpp_charger_id,
        x.credential_id,
        GREATEST(
            clock_timestamp(),
            x.last_seen_at,
            x.booted_at
        )
    INTO
        v_charger,
        v_credential,
        v_now
    FROM public.ocpp_connections x
    JOIN public.ocpp_chargers o
        ON o.id = x.ocpp_charger_id
    WHERE x.id = p_connection
      AND x.disconnected_at IS NULL
      AND x.connection_status = 'connected'
      AND x.booted_at IS NOT NULL
      AND o.connection_status = 'connected'
      AND o.registration_status = 'accepted'
      AND o.device_type = 'simulator';

    IF NOT FOUND THEN

        RAISE EXCEPTION 'Accepted registration required'
            USING ERRCODE = '42501';

    END IF;

    IF NOT EXISTS (

        SELECT 1
        FROM public.dg_ocpp_gateway_auth_lookup(
            p_identity,
            p_protocol,
            false
        ) a
        WHERE a.ocpp_charger_id = v_charger
          AND a.credential_id = v_credential
          AND a.device_type = 'simulator'

    ) THEN

        RAISE EXCEPTION 'Connection authorization failed'
            USING ERRCODE = '42501';

    END IF;

    v_protocol_code := CASE p_protocol
        WHEN 'ocpp1.6' THEN '1.6J'
        WHEN 'ocpp2.0.1' THEN '2.0.1'
    END;

    UPDATE public.ocpp_connections
    SET
        last_seen_at = v_now,
        last_heartbeat_at = v_now
    WHERE id = p_connection
      AND disconnected_at IS NULL;

    IF NOT FOUND THEN

        RAISE EXCEPTION 'Heartbeat update failed';

    END IF;

    UPDATE public.ocpp_chargers
    SET
        last_heartbeat_at = v_now,
        updated_at = v_now
    WHERE id = v_charger
      AND connection_status = 'connected'
      AND registration_status = 'accepted'
      AND device_type = 'simulator';

    IF NOT FOUND THEN

        RAISE EXCEPTION 'Charger heartbeat update failed';

    END IF;

    IF p_protocol = 'ocpp1.6' THEN

        INSERT INTO public.ocpp16_heartbeats (
            id,
            ocpp_charger_id,
            received_at,
            server_timestamp
        )
        VALUES (
            gen_random_uuid(),
            v_charger,
            v_now,
            v_now
        );

    END IF;

    INSERT INTO public.ocpp_messages (
        id,
        ocpp_charger_id,
        connection_id,
        message_id,
        message_type,
        action,
        direction,
        protocol_version,
        processing_status,
        received_at,
        processed_at
    )
    VALUES (
        gen_random_uuid(),
        v_charger,
        p_connection,
        p_message_id,
        'CALL',
        'Heartbeat',
        'inbound',
        v_protocol_code,
        'processed',
        v_now,
        v_now
    );

    RETURN v_now;

END

$$;

CREATE FUNCTION public.dg_ocpp_boot_authorized(p_connection uuid, p_charger uuid, p_credential uuid, p_credential_version integer, p_identity text, p_protocol text, p_message_id text, p_vendor text, p_model text, p_firmware text, p_serial text) RETURNS timestamp with time zone
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$

DECLARE

    v_persisted_at timestamptz;

BEGIN
    PERFORM pg_catalog.set_config('dgcharge.import_batch', '', true);

    -- DGCHARGE_OCPP_ATOMIC_BOOT_V1

    IF session_user <> 'dgcharge_ocpp_login'
       OR current_database() <> 'postgres'
    THEN
        RAISE EXCEPTION
            'Gateway access required'
            USING ERRCODE = '42501';
    END IF;

    -- Authorization acquires the shared
    -- charger-specific transaction lock.

    IF public.dg_ocpp_connection_authorize(
        p_connection,
        p_charger,
        p_credential,
        p_credential_version,
        p_identity,
        p_protocol
    ) IS DISTINCT FROM true
    THEN

        RAISE EXCEPTION
            'Connection authorization denied'
            USING ERRCODE = '42501';

    END IF;

    -- The transaction lock remains held
    -- throughout persistence.

    v_persisted_at :=
        public.dg_ocpp_boot_persist(
            p_connection,
            p_identity,
            p_protocol,
            p_message_id,
            p_vendor,
            p_model,
            p_firmware,
            p_serial
        );

    IF v_persisted_at IS NULL THEN
        RAISE EXCEPTION
            'Boot persistence returned no timestamp';
    END IF;

    RETURN v_persisted_at;

END

$$;

CREATE FUNCTION public.dg_ocpp_heartbeat_authorized(p_connection uuid, p_charger uuid, p_credential uuid, p_credential_version integer, p_identity text, p_protocol text, p_message_id text) RETURNS timestamp with time zone
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$

DECLARE

    v_persisted_at timestamptz;

BEGIN
    PERFORM pg_catalog.set_config('dgcharge.import_batch', '', true);

    -- DGCHARGE_OCPP_ATOMIC_HEARTBEAT_V1

    IF session_user <> 'dgcharge_ocpp_login'
       OR current_database() <> 'postgres'
    THEN
        RAISE EXCEPTION
            'Gateway access required'
            USING ERRCODE = '42501';
    END IF;

    IF public.dg_ocpp_connection_authorize(
        p_connection,
        p_charger,
        p_credential,
        p_credential_version,
        p_identity,
        p_protocol
    ) IS DISTINCT FROM true
    THEN

        RAISE EXCEPTION
            'Connection authorization denied'
            USING ERRCODE = '42501';

    END IF;

    v_persisted_at :=
        public.dg_ocpp_heartbeat_persist(
            p_connection,
            p_identity,
            p_protocol,
            p_message_id
        );

    IF v_persisted_at IS NULL THEN
        RAISE EXCEPTION
            'Heartbeat persistence returned no timestamp';
    END IF;

    RETURN v_persisted_at;

END

$$;

CREATE FUNCTION public.dg_ocpp_status_authorized(p_connection uuid, p_charger uuid, p_credential uuid, p_credential_version integer, p_identity text, p_protocol text, p_message_id text, p_evse_number integer, p_connector_number integer, p_status text, p_error_code text, p_info text, p_reported_at timestamp with time zone) RETURNS timestamp with time zone
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$

DECLARE

    v_charger_id uuid;

    v_connector_id uuid;

    v_now timestamptz;

    v_reported_at timestamptz;

    v_protocol_code text;

    v_normalized_status text;

    v_mapping_count integer;

BEGIN
    PERFORM pg_catalog.set_config('dgcharge.import_batch', '', true);

    -- DGCHARGE_OCPP_ATOMIC_STATUS_V1
-- DGCHARGE_CONNECTION_SCOPED_STATUS_V1

    -- ========================================
    -- Gateway identity
    -- ========================================

    IF session_user <> 'dgcharge_ocpp_login'
       OR current_database() <> 'postgres'
    THEN

        RAISE EXCEPTION
            'Gateway access required'
            USING ERRCODE = '42501';

    END IF;

    -- ========================================
    -- Common request validation
    -- ========================================

    IF p_connection IS NULL

       OR p_charger IS NULL

       OR p_credential IS NULL

       OR p_credential_version IS NULL

       OR p_credential_version < 1

       OR p_identity IS NULL

       OR p_protocol IS NULL

       OR p_protocol NOT IN (
           'ocpp1.6',
           'ocpp2.0.1'
       )

       OR p_message_id IS NULL

       OR length(p_message_id)
           NOT BETWEEN 1 AND 36

       OR p_message_id ~ '[[:cntrl:]]'

       OR p_connector_number IS NULL

       OR p_connector_number < 0

       OR p_status IS NULL

       OR (
           p_reported_at IS NOT NULL
           AND NOT isfinite(p_reported_at)
       )

    THEN

        RAISE EXCEPTION
            'Invalid status request'
            USING ERRCODE = '22023';

    END IF;

    -- ========================================
    -- Protocol-specific validation
    -- ========================================

    IF p_protocol = 'ocpp1.6' THEN

        v_protocol_code := '1.6J';

        IF p_evse_number IS NOT NULL

           OR p_status NOT IN (
               'Available',
               'Preparing',
               'Charging',
               'SuspendedEV',
               'SuspendedEVSE',
               'Finishing',
               'Reserved',
               'Unavailable',
               'Faulted'
           )

           OR p_error_code IS NULL

           OR p_error_code NOT IN (
               'ConnectorLockFailure',
               'EVCommunicationError',
               'GroundFailure',
               'HighTemperature',
               'InternalError',
               'LocalListConflict',
               'NoError',
               'OtherError',
               'OverCurrentFailure',
               'OverVoltage',
               'PowerMeterFailure',
               'PowerSwitchFailure',
               'ReaderFailure',
               'ResetFailure',
               'UnderVoltage',
               'WeakSignal'
           )

           OR (
               p_info IS NOT NULL
               AND length(p_info) > 50
           )

        THEN

            RAISE EXCEPTION
                'Invalid OCPP 1.6 status payload'
                USING ERRCODE = '22023';

        END IF;

        IF p_connector_number = 0

           AND p_status NOT IN (
               'Available',
               'Unavailable',
               'Faulted'
           )

        THEN

            RAISE EXCEPTION
                'Invalid charger-level status'
                USING ERRCODE = '22023';

        END IF;

    ELSE

        v_protocol_code := '2.0.1';

        IF p_evse_number IS NULL

           OR p_evse_number <= 0

           OR p_connector_number <= 0

           OR p_reported_at IS NULL

           OR p_error_code IS NOT NULL

           OR p_info IS NOT NULL

           OR p_status NOT IN (
               'Available',
               'Occupied',
               'Reserved',
               'Unavailable',
               'Faulted'
           )

        THEN

            RAISE EXCEPTION
                'Invalid OCPP 2.0.1 status payload'
                USING ERRCODE = '22023';

        END IF;

    END IF;

    -- ========================================
    -- Atomic authorization
    -- ========================================

    IF public.dg_ocpp_connection_authorize(

        p_connection,
        p_charger,
        p_credential,
        p_credential_version,
        p_identity,
        p_protocol

    ) IS DISTINCT FROM true

    THEN

        RAISE EXCEPTION
            'Connection authorization denied'
            USING ERRCODE = '42501';

    END IF;

    -- Existing authorization function holds
    -- the shared charger transaction lock.

    -- ========================================
    -- Accepted registration required
    -- ========================================

    SELECT

        o.charger_id,

        GREATEST(
            clock_timestamp(),
            x.last_seen_at,
            x.booted_at
        )

    INTO

        v_charger_id,
        v_now

    FROM public.ocpp_connections x

    JOIN public.ocpp_chargers o
        ON o.id = x.ocpp_charger_id

    JOIN public.chargers c
        ON c.id = o.charger_id

    WHERE x.id = p_connection

      AND x.ocpp_charger_id = p_charger

      AND x.credential_id = p_credential

      AND x.disconnected_at IS NULL

      AND x.connection_status = 'connected'

      AND x.booted_at IS NOT NULL

      AND o.connection_status = 'connected'

      AND o.registration_status = 'accepted'

      AND o.device_type = 'simulator'

      AND c.deleted_at IS NULL

      AND c.ocpp_version = v_protocol_code;

    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Accepted registration required'
            USING ERRCODE = '42501';

    END IF;

    v_reported_at := COALESCE(
        p_reported_at,
        v_now
    );

    -- Reject timestamps excessively ahead
    -- of the server clock.

    IF v_reported_at >
        clock_timestamp() + interval '5 minutes'
    THEN

        RAISE EXCEPTION
            'Status timestamp exceeds future tolerance'
            USING ERRCODE = '22023';

    END IF;

    -- ========================================
    -- Hardware mapping
    -- ========================================

    IF p_protocol = 'ocpp1.6' THEN

        IF p_connector_number > 0 THEN

            SELECT

                count(*)::integer

            INTO v_mapping_count

            FROM public.connectors co

            JOIN public.evse_connector_mappings m

                ON m.connector_id = co.id

               AND m.charger_id = co.charger_id

            WHERE co.charger_id = v_charger_id

              AND co.ocpp_connector_id =
                  p_connector_number;

            IF v_mapping_count <> 1 THEN

                RAISE EXCEPTION
                    'Unknown or ambiguous connector'
                    USING ERRCODE = '22023';

            END IF;

            SELECT co.id

            INTO STRICT v_connector_id

            FROM public.connectors co

            JOIN public.evse_connector_mappings m

                ON m.connector_id = co.id

               AND m.charger_id = co.charger_id

            WHERE co.charger_id = v_charger_id

              AND co.ocpp_connector_id =
                  p_connector_number;

        ELSE

            v_connector_id := NULL;

        END IF;

    ELSE

        SELECT co.id

        INTO v_connector_id

        FROM public.evses e

        JOIN public.evse_connector_mappings m

            ON m.evse_id = e.id

           AND m.charger_id = e.charger_id

        JOIN public.connectors co

            ON co.id = m.connector_id

           AND co.charger_id = m.charger_id

        WHERE e.charger_id = v_charger_id

          AND e.evse_number = p_evse_number

          AND m.evse_connector_number =
              p_connector_number;

        IF NOT FOUND THEN

            RAISE EXCEPTION
                'Unknown EVSE connector mapping'
                USING ERRCODE = '22023';

        END IF;

    END IF;

    -- ========================================
    -- Normalize internal status
    -- ========================================

    v_normalized_status := CASE p_status

        WHEN 'Available' THEN 'available'

        WHEN 'Preparing' THEN 'preparing'

        WHEN 'Charging' THEN 'charging'

        WHEN 'SuspendedEV' THEN 'suspended_ev'

        WHEN 'SuspendedEVSE' THEN 'suspended_evse'

        WHEN 'Finishing' THEN 'finishing'

        WHEN 'Occupied' THEN 'occupied'

        WHEN 'Reserved' THEN 'reserved'

        WHEN 'Unavailable' THEN 'unavailable'

        WHEN 'Faulted' THEN 'faulted'

    END;

    IF v_normalized_status IS NULL THEN

        RAISE EXCEPTION
            'Status normalization failed';

    END IF;

    -- ========================================
    -- Reserve inbound message identity
    -- ========================================

    INSERT INTO public.ocpp_messages (

        id,
        ocpp_charger_id,
        connection_id,
        message_id,
        message_type,
        action,
        direction,
        protocol_version,
        processing_status,
        received_at,
        processed_at

    )
    VALUES (

        gen_random_uuid(),
        p_charger,
        p_connection,
        p_message_id,
        'CALL',
        'StatusNotification',
        'inbound',
        v_protocol_code,
        'processed',
        v_now,
        v_now

    );

    -- Existing unique index rejects duplicate
    -- inbound message IDs within a connection.

    -- ========================================
    -- Protocol-specific history
    -- ========================================

    IF p_protocol = 'ocpp1.6' THEN

        INSERT INTO
            public.ocpp16_status_notifications (

                id,
                ocpp_charger_id,
                connector_id,
                connector_status,
                error_code,
                info,
                status_timestamp,
                received_at

            )
            VALUES (

                gen_random_uuid(),
                p_charger,
                v_connector_id,
                p_status,
                p_error_code,
                p_info,
                v_reported_at,
                v_now

            );

    ELSE

        INSERT INTO
            public.ocpp201_status_notifications (

                id,
                ocpp_charger_id,
                evse_id,
                connector_id,
                connector_status,
                timestamp,
                received_at

            )
            VALUES (

                gen_random_uuid(),
                p_charger,
                p_evse_number,
                v_connector_id,
                p_status,
                v_reported_at,
                v_now

            );

    END IF;

    -- ========================================
    -- Normalized status history
    -- ========================================

    IF v_connector_id IS NULL THEN

        INSERT INTO public.charger_status_history (

            id,
            charger_id,
            connection_id,
            status,
            error_code,
            info,
            source_protocol,
            reported_at,
            received_at

        )
        VALUES (
            gen_random_uuid(),
            v_charger_id,
            p_connection,
            v_normalized_status,
            p_error_code,
            p_info,
            v_protocol_code,
            v_reported_at,
            v_now

        );

    ELSE

        INSERT INTO public.connector_status_history (

            id,
            connector_id,
            connection_id,
            status,
            error_code,
            source_protocol,
            reported_at,
            received_at

        )
        VALUES (
            gen_random_uuid(),
            v_connector_id,
            p_connection,
            v_normalized_status,
            p_error_code,
            v_protocol_code,
            v_reported_at,
            v_now

        );

    END IF;

    -- ========================================
    -- Refresh connection activity
    -- ========================================

    UPDATE public.ocpp_connections

    SET last_seen_at = GREATEST(
        last_seen_at,
        v_now
    )

    WHERE id = p_connection

      AND ocpp_charger_id = p_charger

      AND credential_id = p_credential

      AND disconnected_at IS NULL

      AND connection_status = 'connected';

    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Connection activity update failed';

    END IF;

    -- StatusNotification is not a Heartbeat.
    -- Do not update last_heartbeat_at.

    RETURN v_now;

END;

$$;

ALTER FUNCTION public.dg_ocpp_gateway_auth_lookup(p_identity text, p_protocol text, p_secure_transport boolean) OWNER TO dgcharge_ocpp_owner;
REVOKE ALL ON FUNCTION public.dg_ocpp_gateway_auth_lookup(p_identity text, p_protocol text, p_secure_transport boolean) FROM PUBLIC, anon, authenticated, service_role, dgcharge_app;
GRANT EXECUTE ON FUNCTION public.dg_ocpp_gateway_auth_lookup(p_identity text, p_protocol text, p_secure_transport boolean) TO dgcharge_ocpp_login;
ALTER FUNCTION public.dg_ocpp_connection_close(p_connection uuid, p_reason text) OWNER TO dgcharge_ocpp_owner;
REVOKE ALL ON FUNCTION public.dg_ocpp_connection_close(p_connection uuid, p_reason text) FROM PUBLIC, anon, authenticated, service_role, dgcharge_app;
GRANT EXECUTE ON FUNCTION public.dg_ocpp_connection_close(p_connection uuid, p_reason text) TO dgcharge_ocpp_login;
ALTER FUNCTION public.dg_ocpp_connection_open(p_charger uuid, p_credential uuid, p_connection uuid, p_identity text, p_protocol text, p_address inet) OWNER TO dgcharge_ocpp_owner;
REVOKE ALL ON FUNCTION public.dg_ocpp_connection_open(p_charger uuid, p_credential uuid, p_connection uuid, p_identity text, p_protocol text, p_address inet) FROM PUBLIC, anon, authenticated, service_role, dgcharge_app;
GRANT EXECUTE ON FUNCTION public.dg_ocpp_connection_open(p_charger uuid, p_credential uuid, p_connection uuid, p_identity text, p_protocol text, p_address inet) TO dgcharge_ocpp_login;
ALTER FUNCTION public.dg_ocpp_connection_touch(p_connection uuid) OWNER TO dgcharge_ocpp_owner;
REVOKE ALL ON FUNCTION public.dg_ocpp_connection_touch(p_connection uuid) FROM PUBLIC, anon, authenticated, service_role, dgcharge_app;
GRANT EXECUTE ON FUNCTION public.dg_ocpp_connection_touch(p_connection uuid) TO dgcharge_ocpp_login;
ALTER FUNCTION public.dg_ocpp_connection_recover() OWNER TO dgcharge_ocpp_owner;
REVOKE ALL ON FUNCTION public.dg_ocpp_connection_recover() FROM PUBLIC, anon, authenticated, service_role, dgcharge_app;
GRANT EXECUTE ON FUNCTION public.dg_ocpp_connection_recover() TO dgcharge_ocpp_login;
ALTER FUNCTION public.dg_ocpp_connection_authorize(p_connection uuid, p_charger uuid, p_credential uuid, p_credential_version integer, p_identity text, p_protocol text) OWNER TO dgcharge_ocpp_owner;
REVOKE ALL ON FUNCTION public.dg_ocpp_connection_authorize(p_connection uuid, p_charger uuid, p_credential uuid, p_credential_version integer, p_identity text, p_protocol text) FROM PUBLIC, anon, authenticated, service_role, dgcharge_app;
GRANT EXECUTE ON FUNCTION public.dg_ocpp_connection_authorize(p_connection uuid, p_charger uuid, p_credential uuid, p_credential_version integer, p_identity text, p_protocol text) TO dgcharge_ocpp_login;
ALTER FUNCTION public.dg_ocpp_boot_persist(p_connection uuid, p_identity text, p_protocol text, p_message_id text, p_vendor text, p_model text, p_firmware text, p_serial text) OWNER TO dgcharge_ocpp_owner;
REVOKE ALL ON FUNCTION public.dg_ocpp_boot_persist(p_connection uuid, p_identity text, p_protocol text, p_message_id text, p_vendor text, p_model text, p_firmware text, p_serial text) FROM PUBLIC, anon, authenticated, service_role, dgcharge_app;
ALTER FUNCTION public.dg_ocpp_heartbeat_persist(p_connection uuid, p_identity text, p_protocol text, p_message_id text) OWNER TO dgcharge_ocpp_owner;
REVOKE ALL ON FUNCTION public.dg_ocpp_heartbeat_persist(p_connection uuid, p_identity text, p_protocol text, p_message_id text) FROM PUBLIC, anon, authenticated, service_role, dgcharge_app;
ALTER FUNCTION public.dg_ocpp_boot_authorized(p_connection uuid, p_charger uuid, p_credential uuid, p_credential_version integer, p_identity text, p_protocol text, p_message_id text, p_vendor text, p_model text, p_firmware text, p_serial text) OWNER TO dgcharge_ocpp_owner;
REVOKE ALL ON FUNCTION public.dg_ocpp_boot_authorized(p_connection uuid, p_charger uuid, p_credential uuid, p_credential_version integer, p_identity text, p_protocol text, p_message_id text, p_vendor text, p_model text, p_firmware text, p_serial text) FROM PUBLIC, anon, authenticated, service_role, dgcharge_app;
GRANT EXECUTE ON FUNCTION public.dg_ocpp_boot_authorized(p_connection uuid, p_charger uuid, p_credential uuid, p_credential_version integer, p_identity text, p_protocol text, p_message_id text, p_vendor text, p_model text, p_firmware text, p_serial text) TO dgcharge_ocpp_login;
ALTER FUNCTION public.dg_ocpp_heartbeat_authorized(p_connection uuid, p_charger uuid, p_credential uuid, p_credential_version integer, p_identity text, p_protocol text, p_message_id text) OWNER TO dgcharge_ocpp_owner;
REVOKE ALL ON FUNCTION public.dg_ocpp_heartbeat_authorized(p_connection uuid, p_charger uuid, p_credential uuid, p_credential_version integer, p_identity text, p_protocol text, p_message_id text) FROM PUBLIC, anon, authenticated, service_role, dgcharge_app;
GRANT EXECUTE ON FUNCTION public.dg_ocpp_heartbeat_authorized(p_connection uuid, p_charger uuid, p_credential uuid, p_credential_version integer, p_identity text, p_protocol text, p_message_id text) TO dgcharge_ocpp_login;
ALTER FUNCTION public.dg_ocpp_status_authorized(p_connection uuid, p_charger uuid, p_credential uuid, p_credential_version integer, p_identity text, p_protocol text, p_message_id text, p_evse_number integer, p_connector_number integer, p_status text, p_error_code text, p_info text, p_reported_at timestamp with time zone) OWNER TO dgcharge_ocpp_owner;
REVOKE ALL ON FUNCTION public.dg_ocpp_status_authorized(p_connection uuid, p_charger uuid, p_credential uuid, p_credential_version integer, p_identity text, p_protocol text, p_message_id text, p_evse_number integer, p_connector_number integer, p_status text, p_error_code text, p_info text, p_reported_at timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role, dgcharge_app;
GRANT EXECUTE ON FUNCTION public.dg_ocpp_status_authorized(p_connection uuid, p_charger uuid, p_credential uuid, p_credential_version integer, p_identity text, p_protocol text, p_message_id text, p_evse_number integer, p_connector_number integer, p_status text, p_error_code text, p_info text, p_reported_at timestamp with time zone) TO dgcharge_ocpp_login;
REVOKE CREATE ON SCHEMA public FROM dgcharge_ocpp_owner;
COMMIT;
