-- DGCharge demo availability migration. Uses existing resolver definitions from DG_Database_2.sql.
-- Apply only after confirming the demo telemetry tables are empty and migration 007 tariff resolution exists.
-- This migration adds the resolver's minimum telemetry dependencies. It does not fabricate historical telemetry.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

DO $$
BEGIN
    IF to_regprocedure('public.dg_resolve_effective_tariff(uuid,timestamp with time zone)') IS NULL THEN
        RAISE EXCEPTION 'The existing effective tariff resolver is required';
    END IF;
    IF EXISTS (SELECT 1 FROM public.ocpp_connections)
       OR EXISTS (SELECT 1 FROM public.charger_status_history)
       OR EXISTS (SELECT 1 FROM public.connector_status_history) THEN
        RAISE EXCEPTION 'Existing telemetry requires a separate compatibility migration';
    END IF;
END;
$$;

ALTER TABLE public.ocpp_connections
    ADD COLUMN last_seen_at timestamp with time zone NOT NULL,
    ADD COLUMN booted_at timestamp with time zone,
    ADD COLUMN last_heartbeat_at timestamp with time zone;
ALTER TABLE public.charger_status_history
    ADD COLUMN connection_id uuid NOT NULL REFERENCES public.ocpp_connections(id);
ALTER TABLE public.connector_status_history
    ADD COLUMN connection_id uuid NOT NULL REFERENCES public.ocpp_connections(id);

CREATE FUNCTION public.dg_resolve_charger_current_status(p_charger_id uuid) RETURNS TABLE(charger_id uuid, connection_id uuid, protocol_version text, connection_state text, registration_state text, reported_status text, error_code text, current_status text, connected_at timestamp with time zone, booted_at timestamp with time zone, last_seen_at timestamp with time zone, last_heartbeat_at timestamp with time zone, status_reported_at timestamp with time zone, status_received_at timestamp with time zone, resolved_at timestamp with time zone)
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$

    -- DGCHARGE_CURRENT_CHARGER_STATUS_V1

    WITH resource AS (

        SELECT
            c.id AS charger_id,
            c.ocpp_version::text AS protocol_version,
            o.connection_status::text AS stored_connection,
            o.registration_status::text AS registration_state,
            x.id AS connection_id,
            x.connected_at,
            x.booted_at,
            x.last_seen_at,
            x.last_heartbeat_at,
            statement_timestamp() AS resolved_at

        FROM public.chargers c

        JOIN public.stations s
            ON s.id = c.station_id

        LEFT JOIN public.ocpp_chargers o
            ON o.charger_id = c.id

        LEFT JOIN public.ocpp_connections x
            ON x.ocpp_charger_id = o.id
           AND x.disconnected_at IS NULL
           AND x.connection_status = 'connected'

        WHERE c.id = p_charger_id
          AND c.deleted_at IS NULL
          AND s.deleted_at IS NULL

    ),

    connection_state AS (

        SELECT
            r.*,

            CASE

                WHEN r.connection_id IS NULL
                    THEN 'offline'

                WHEN r.stored_connection
                    IS DISTINCT FROM 'connected'
                    THEN 'offline'

                WHEN r.last_seen_at <=
                    r.resolved_at - interval '120 seconds'
                    THEN 'offline'

                WHEN r.last_seen_at > r.resolved_at
                    THEN 'offline'

                WHEN r.booted_at IS NULL
                    OR r.registration_state
                        IS DISTINCT FROM 'accepted'
                    THEN 'not_registered'

                WHEN r.booted_at > r.resolved_at
                    THEN 'offline'

                WHEN COALESCE(
                    r.last_heartbeat_at,
                    r.booted_at
                ) <= r.resolved_at - interval '150 seconds'
                    THEN 'offline'

                WHEN r.last_heartbeat_at > r.resolved_at
                    THEN 'offline'

                ELSE 'online'

            END AS live_state

        FROM resource r

    )

    SELECT
        r.charger_id,
        r.connection_id,
        r.protocol_version,
        r.live_state,
        COALESCE(r.registration_state, 'pending'),

        h.status::text,
        h.error_code::text,

        CASE

            WHEN r.live_state <> 'online'
                THEN r.live_state

            WHEN h.id IS NULL
                THEN 'unknown'

            WHEN EXISTS (

                SELECT 1
                FROM public.charger_status_history q

                WHERE q.charger_id = r.charger_id
                  AND q.connection_id = r.connection_id
                  AND q.source_protocol = r.protocol_version
                  AND q.received_at >= r.booted_at
                  AND q.reported_at = h.reported_at
                  AND q.received_at = h.received_at
                  AND (
                      q.status IS DISTINCT FROM h.status
                      OR q.error_code
                          IS DISTINCT FROM h.error_code
                  )

            ) THEN 'unknown'

            WHEN h.status = 'faulted'
                THEN 'faulted'

            WHEN h.error_code IS NOT NULL
                AND h.error_code <> 'NoError'
                THEN 'faulted'

            WHEN h.status IN (
                'available',
                'unavailable'
            ) THEN h.status::text

            ELSE 'unknown'

        END,

        r.connected_at,
        r.booted_at,
        r.last_seen_at,
        r.last_heartbeat_at,
        h.reported_at,
        h.received_at,
        r.resolved_at

    FROM connection_state r

    LEFT JOIN LATERAL (

        SELECT sh.*

        FROM public.charger_status_history sh

        WHERE r.live_state = 'online'
          AND sh.charger_id = r.charger_id
          AND sh.connection_id = r.connection_id
          AND sh.source_protocol = r.protocol_version
          AND sh.received_at >= r.booted_at
          AND sh.received_at <= r.resolved_at
          AND sh.reported_at >= r.booted_at
          AND sh.reported_at <= r.resolved_at

        ORDER BY
            sh.reported_at DESC NULLS LAST,
            sh.received_at DESC NULLS LAST,
            sh.id DESC

        LIMIT 1

    ) h ON true;

$$;

CREATE FUNCTION public.dg_resolve_connector_current_status(p_connector_id uuid) RETURNS TABLE(connector_id uuid, charger_id uuid, evse_id uuid, connection_id uuid, protocol_version text, connection_state text, registration_state text, charger_current_status text, reported_status text, error_code text, current_status text, status_reported_at timestamp with time zone, status_received_at timestamp with time zone, resolved_at timestamp with time zone)
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$

    -- DGCHARGE_CURRENT_CONNECTOR_STATUS_V1

    WITH resource AS (

        SELECT
            c.id AS connector_id,
            c.charger_id,
            m.evse_id,

            r.connection_id,
            r.protocol_version,
            r.connection_state,
            r.registration_state,
            r.current_status AS charger_current_status,
            r.booted_at,
            r.resolved_at

        FROM public.connectors c

        LEFT JOIN public.evse_connector_mappings m
            ON m.connector_id = c.id
           AND m.charger_id = c.charger_id

        CROSS JOIN LATERAL
            public.dg_resolve_charger_current_status(
                c.charger_id
            ) r

        WHERE c.id = p_connector_id

    )

    SELECT
        r.connector_id,
        r.charger_id,
        r.evse_id,
        r.connection_id,
        r.protocol_version,
        r.connection_state,
        r.registration_state,
        r.charger_current_status,

        h.status::text,
        h.error_code::text,

        CASE

            WHEN r.connection_state <> 'online'
                THEN r.connection_state

            WHEN r.evse_id IS NULL
                THEN 'unknown'

            WHEN r.charger_current_status = 'faulted'
                THEN 'faulted'

            WHEN r.charger_current_status = 'unavailable'
                THEN 'unavailable'

            WHEN h.id IS NULL
                THEN 'unknown'

            WHEN EXISTS (

                SELECT 1
                FROM public.connector_status_history q

                WHERE q.connector_id = r.connector_id
                  AND q.connection_id = r.connection_id
                  AND q.source_protocol = r.protocol_version
                  AND q.received_at >= r.booted_at
                  AND q.reported_at = h.reported_at
                  AND q.received_at = h.received_at
                  AND (
                      q.status IS DISTINCT FROM h.status
                      OR q.error_code
                          IS DISTINCT FROM h.error_code
                  )

            ) THEN 'unknown'

            WHEN h.status = 'faulted'
                THEN 'faulted'

            WHEN h.error_code IS NOT NULL
                AND h.error_code <> 'NoError'
                THEN 'faulted'

            WHEN h.status IN (
                'available',
                'preparing',
                'charging',
                'suspended_ev',
                'suspended_evse',
                'finishing',
                'occupied',
                'reserved',
                'unavailable'
            ) THEN h.status::text

            ELSE 'unknown'

        END,

        h.reported_at,
        h.received_at,
        r.resolved_at

    FROM resource r

    LEFT JOIN LATERAL (

        SELECT sh.*

        FROM public.connector_status_history sh

        WHERE r.connection_state = 'online'
          AND sh.connector_id = r.connector_id
          AND sh.connection_id = r.connection_id
          AND sh.source_protocol = r.protocol_version
          AND sh.received_at >= r.booted_at
          AND sh.received_at <= r.resolved_at
          AND sh.reported_at >= r.booted_at
          AND sh.reported_at <= r.resolved_at

        ORDER BY
            sh.reported_at DESC NULLS LAST,
            sh.received_at DESC NULLS LAST,
            sh.id DESC

        LIMIT 1

    ) h ON true;

$$;

CREATE FUNCTION public.dg_resolve_connector_availability(p_connector_id uuid) RETURNS TABLE(station_id uuid, charger_id uuid, evse_id uuid, connector_id uuid, station_status text, charger_manual_status text, evse_status text, protocol_version text, connection_id uuid, connection_state text, registration_state text, charger_current_status text, reported_status text, current_status text, effective_status text, is_available boolean, has_active_session boolean, evse_busy boolean, has_reservation boolean, evse_reserved boolean, sibling_connector_busy boolean, tariff_id uuid, tariff_assignment_id uuid, price_per_kwh bigint, currency_code text, status_reported_at timestamp with time zone, status_received_at timestamp with time zone, resolved_at timestamp with time zone)
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$

    -- DGCHARGE_EFFECTIVE_AVAILABILITY_V1

    WITH resource AS (

        SELECT
            s.id AS station_id,
            ch.id AS charger_id,
            e.id AS evse_id,
            c.id AS connector_id,

            s.status::text AS station_status,
            ch.manual_status::text AS charger_manual_status,
            e.status::text AS evse_status,

            r.protocol_version,
            r.connection_id,
            r.connection_state,
            r.registration_state,

            r.charger_current_status,
            r.reported_status,
            r.current_status,

            r.status_reported_at,
            r.status_received_at,
            r.resolved_at

        FROM public.connectors c

        JOIN public.chargers ch
            ON ch.id = c.charger_id

        JOIN public.stations s
            ON s.id = ch.station_id

        LEFT JOIN public.evse_connector_mappings m
            ON m.connector_id = c.id
           AND m.charger_id = ch.id

        LEFT JOIN public.evses e
            ON e.id = m.evse_id
           AND e.charger_id = ch.id

        CROSS JOIN LATERAL
            public.dg_resolve_connector_current_status(
                c.id
            ) r

        WHERE c.id = p_connector_id
          AND ch.deleted_at IS NULL
          AND s.deleted_at IS NULL

    ),

    restrictions AS (

        SELECT
            r.*,

            -- Active session on this connector.

            EXISTS (

                SELECT 1
                FROM public.charging_sessions cs

                WHERE cs.connector_id = r.connector_id

                  AND lower(cs.session_status::text)
                      IN (
                          'starting',
                          'preparing',
                          'charging',
                          'suspended',
                          'finishing'
                      )

            ) AS has_active_session,

            -- Active session on another connector
            -- belonging to the same EVSE.

            EXISTS (

                SELECT 1

                FROM public.evse_connector_mappings em

                JOIN public.charging_sessions cs
                    ON cs.connector_id = em.connector_id

                WHERE em.evse_id = r.evse_id
                  AND em.charger_id = r.charger_id
                  AND em.connector_id <> r.connector_id

                  AND lower(cs.session_status::text)
                      IN (
                          'starting',
                          'preparing',
                          'charging',
                          'suspended',
                          'finishing'
                      )

            ) AS evse_busy,

            -- Active reservation on this connector.

            EXISTS (

                SELECT 1
                FROM public.reservations rs

                WHERE rs.connector_id = r.connector_id

                  AND lower(rs.reservation_status::text)
                      IN (
                          'pending',
                          'confirmed',
                          'arrived',
                          'charging'
                      )

            ) AS has_reservation,

            -- Reservation on another connector
            -- belonging to the same EVSE.

            EXISTS (

                SELECT 1

                FROM public.evse_connector_mappings em

                JOIN public.reservations rs
                    ON rs.connector_id = em.connector_id

                WHERE em.evse_id = r.evse_id
                  AND em.charger_id = r.charger_id
                  AND em.connector_id <> r.connector_id

                  AND lower(rs.reservation_status::text)
                      IN (
                          'pending',
                          'confirmed',
                          'arrived',
                          'charging'
                      )

            ) AS evse_reserved,

            -- Physical occupation reported by a
            -- sibling connector, even if a local
            -- charging session has not been created.

            EXISTS (

                SELECT 1

                FROM public.evse_connector_mappings em

                CROSS JOIN LATERAL
                    public.dg_resolve_connector_current_status(
                        em.connector_id
                    ) sibling

                WHERE em.evse_id = r.evse_id
                  AND em.charger_id = r.charger_id
                  AND em.connector_id <> r.connector_id

                  AND sibling.current_status IN (
                      'preparing',
                      'charging',
                      'suspended_ev',
                      'suspended_evse',
                      'finishing',
                      'occupied',
                      'reserved'
                  )

            ) AS sibling_connector_busy

        FROM resource r

    ),

    priced AS (

        SELECT
            r.*,

            t.tariff_id,
            t.assignment_id AS tariff_assignment_id,
            t.price_per_kwh,
            t.currency_code

        FROM restrictions r

        LEFT JOIN LATERAL (

            SELECT
                tr.tariff_id,
                tr.assignment_id,
                tr.price_per_kwh,
                tr.currency_code

            FROM public.dg_resolve_effective_tariff(
                r.connector_id,
                r.resolved_at
            ) tr

            WHERE tr.source_type = 'connector'
              AND tr.connector_id = r.connector_id
              AND tr.station_id = r.station_id
              AND tr.charger_id = r.charger_id
              AND tr.tariff_id IS NOT NULL
              AND tr.assignment_id IS NOT NULL
              AND tr.price_per_kwh > 0
              AND tr.currency_code = 'MMK'

        ) t ON true

    ),

    resolved AS (

        SELECT
            r.*,

            CASE

                WHEN r.station_status
                    IS DISTINCT FROM 'active'
                    THEN 'station_unavailable'

                WHEN r.charger_manual_status
                    IS DISTINCT FROM 'enabled'
                    THEN 'disabled'

                WHEN r.connection_state = 'offline'
                    THEN 'offline'

                WHEN r.connection_state = 'not_registered'
                    THEN 'not_registered'

                WHEN r.connection_state
                    IS DISTINCT FROM 'online'
                    THEN 'unknown'

                WHEN r.registration_state
                    IS DISTINCT FROM 'accepted'
                    THEN 'not_registered'

                WHEN r.charger_current_status = 'faulted'
                    OR r.current_status = 'faulted'
                    THEN 'faulted'

                WHEN r.charger_current_status = 'unavailable'
                    THEN 'unavailable'

                WHEN r.evse_id IS NULL
                    THEN 'mapping_missing'

                WHEN r.evse_status IS NULL
                    OR r.evse_status NOT IN (
                        'unknown',
                        'available'
                    )
                    THEN 'evse_unavailable'

                WHEN r.has_active_session
                    THEN 'session_active'

                WHEN r.evse_busy
                    THEN 'evse_busy'

                WHEN r.has_reservation
                    THEN 'reserved'

                WHEN r.evse_reserved
                    THEN 'evse_reserved'

                WHEN r.sibling_connector_busy
                    THEN 'evse_busy'

                WHEN r.current_status IN (
                    'preparing',
                    'charging',
                    'suspended_ev',
                    'suspended_evse',
                    'finishing',
                    'occupied',
                    'reserved',
                    'unavailable'
                )
                    THEN r.current_status

                WHEN r.current_status
                    IS DISTINCT FROM 'available'
                    THEN 'unknown'

                WHEN r.tariff_id IS NULL
                    OR r.tariff_assignment_id IS NULL
                    OR r.price_per_kwh IS NULL
                    OR r.price_per_kwh <= 0
                    OR r.currency_code
                        IS DISTINCT FROM 'MMK'
                    THEN 'no_rate'

                ELSE 'available'

            END AS effective_status

        FROM priced r

    )

    SELECT
        r.station_id,
        r.charger_id,
        r.evse_id,
        r.connector_id,

        r.station_status,
        r.charger_manual_status,
        r.evse_status,

        r.protocol_version,
        r.connection_id,
        r.connection_state,
        r.registration_state,

        r.charger_current_status,
        r.reported_status,
        r.current_status,
        r.effective_status,

        r.effective_status = 'available',

        r.has_active_session,
        r.evse_busy,

        r.has_reservation,
        r.evse_reserved,

        r.sibling_connector_busy,

        r.tariff_id,
        r.tariff_assignment_id,
        r.price_per_kwh,
        r.currency_code,

        r.status_reported_at,
        r.status_received_at,
        r.resolved_at

    FROM resolved r;

$$;

REVOKE ALL ON FUNCTION public.dg_resolve_charger_current_status(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.dg_resolve_connector_current_status(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.dg_resolve_connector_availability(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dg_resolve_charger_current_status(uuid) TO dgcharge_app;
GRANT EXECUTE ON FUNCTION public.dg_resolve_connector_current_status(uuid) TO dgcharge_app;
GRANT EXECUTE ON FUNCTION public.dg_resolve_connector_availability(uuid) TO dgcharge_app;

-- Verify the resolver respects the existing absence of active telemetry before commit.
DO $$
BEGIN
    IF NOT has_function_privilege('dgcharge_app', 'public.dg_resolve_charger_current_status(uuid)', 'EXECUTE')
       OR NOT has_function_privilege('dgcharge_app', 'public.dg_resolve_connector_current_status(uuid)', 'EXECUTE')
       OR NOT has_function_privilege('dgcharge_app', 'public.dg_resolve_connector_availability(uuid)', 'EXECUTE') THEN
        RAISE EXCEPTION 'The application role cannot use the availability resolvers';
    END IF;
    IF EXISTS (
        SELECT 1 FROM public.connectors c
        JOIN public.chargers ch ON ch.id = c.charger_id AND ch.deleted_at IS NULL
        JOIN public.stations s ON s.id = ch.station_id AND s.deleted_at IS NULL
        LEFT JOIN LATERAL public.dg_resolve_connector_availability(c.id) a ON true
        WHERE a.connector_id IS NULL OR a.is_available IS DISTINCT FROM false
            OR a.current_status IS DISTINCT FROM 'offline'
    ) THEN
        RAISE EXCEPTION 'Availability resolver validation failed';
    END IF;
END;
$$;
COMMIT;
