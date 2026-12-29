-- Incremental charger credential and tariff migration, based on main f4b306c.
-- Existing data, role matrix and operational authorization functions remain in place.
BEGIN;
SET LOCAL search_path TO public, extensions, pg_catalog;

-- Validate existing records before tightening constraints. PostgreSQL aborts the
-- entire transaction if an existing value or relationship is incompatible.
ALTER TABLE public.ocpp_chargers
    ADD COLUMN device_type varchar(20) NOT NULL DEFAULT 'unclassified',
    ADD CONSTRAINT dg_ocpp_device_type_check CHECK (device_type IN ('unclassified','physical','simulator'));
ALTER TABLE public.tariffs
    ALTER COLUMN tariff_code SET NOT NULL,
    ALTER COLUMN tariff_name SET NOT NULL,
    ALTER COLUMN currency_code SET NOT NULL,
    ALTER COLUMN price_per_kwh SET NOT NULL,
    ALTER COLUMN status SET DEFAULT 'active',
    ALTER COLUMN status SET NOT NULL,
    ADD CONSTRAINT dg_tariff_code_not_blank CHECK (btrim(tariff_code) <> ''),
    ADD CONSTRAINT dg_tariff_name_not_blank CHECK (btrim(tariff_name) <> ''),
    ADD CONSTRAINT dg_tariff_price_integer CHECK (price_per_kwh > 0 AND price_per_kwh = trunc(price_per_kwh) AND price_per_kwh <= 9223372036854775807::numeric),
    ADD CONSTRAINT dg_tariff_status_check CHECK (status IN ('active','inactive'));
ALTER TABLE public.station_tariffs
    ALTER COLUMN station_id SET NOT NULL,
    ALTER COLUMN tariff_id SET NOT NULL,
    ALTER COLUMN effective_from SET NOT NULL;
ALTER TABLE public.connector_tariffs
    ALTER COLUMN connector_id SET NOT NULL,
    ALTER COLUMN tariff_id SET NOT NULL,
    ALTER COLUMN effective_from SET NOT NULL;
ALTER TABLE public.charging_session_tariffs
    ADD COLUMN charger_tariff_id uuid,
    ALTER COLUMN session_id SET NOT NULL,
    ALTER COLUMN tariff_name_snapshot SET NOT NULL,
    ALTER COLUMN price_per_kwh SET NOT NULL,
    ALTER COLUMN currency_code SET NOT NULL,
    ALTER COLUMN effective_at SET NOT NULL,
    ADD CONSTRAINT dg_session_tariff_positive_price CHECK (price_per_kwh > 0),
    ADD CONSTRAINT dg_session_tariff_single_source CHECK (num_nonnulls(station_tariff_id,charger_tariff_id,connector_tariff_id)=1);


CREATE TABLE public.charger_tariffs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    charger_id uuid NOT NULL,
    tariff_id uuid NOT NULL,
    effective_from timestamp with time zone NOT NULL,
    effective_to timestamp with time zone,
    created_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT dg_charger_tariff_interval CHECK (((effective_to IS NULL) OR (effective_to > effective_from)))
);


ALTER TABLE public.charger_tariffs OWNER TO postgres;

CREATE TABLE public.ocpp_charger_credentials (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    ocpp_charger_id uuid NOT NULL,
    password_hash text NOT NULL,
    credential_version integer NOT NULL,
    created_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    revoked_by uuid,
    revoked_at timestamp with time zone,
    CONSTRAINT dg_ocpp_credential_version_check CHECK ((credential_version > 0)),
    CONSTRAINT dg_ocpp_password_hash_check CHECK (((password_hash ~~ '$argon2id$%'::text) AND ((length(password_hash) >= 60) AND (length(password_hash) <= 512)))),
    CONSTRAINT dg_ocpp_revocation_pair_check CHECK ((((revoked_at IS NULL) AND (revoked_by IS NULL)) OR ((revoked_at IS NOT NULL) AND (revoked_by IS NOT NULL)))),
    CONSTRAINT dg_ocpp_revocation_time_check CHECK (((revoked_at IS NULL) OR (revoked_at >= created_at)))
);


ALTER TABLE public.ocpp_charger_credentials OWNER TO postgres;

ALTER TABLE ONLY public.charger_tariffs
    ADD CONSTRAINT charger_tariffs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.charger_tariffs
    ADD CONSTRAINT dg_charger_tariff_overlap EXCLUDE USING gist (charger_id WITH =, tstzrange(effective_from, effective_to, '[)'::text) WITH &&);

ALTER TABLE ONLY public.ocpp_charger_credentials
    ADD CONSTRAINT dg_ocpp_credential_version_unique UNIQUE (ocpp_charger_id, credential_version);

ALTER TABLE ONLY public.charging_session_tariffs
    ADD CONSTRAINT dg_session_tariff_unique UNIQUE (session_id);

ALTER TABLE ONLY public.ocpp_charger_credentials
    ADD CONSTRAINT ocpp_charger_credentials_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.charger_tariffs
    ADD CONSTRAINT charger_tariffs_charger_id_fkey FOREIGN KEY (charger_id) REFERENCES public.chargers(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.charger_tariffs
    ADD CONSTRAINT charger_tariffs_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.account_identities(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.charger_tariffs
    ADD CONSTRAINT charger_tariffs_tariff_id_fkey FOREIGN KEY (tariff_id) REFERENCES public.tariffs(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.charging_session_tariffs
    ADD CONSTRAINT dg_session_tariff_charger_fk FOREIGN KEY (charger_tariff_id) REFERENCES public.charger_tariffs(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.charging_session_tariffs
    ADD CONSTRAINT dg_session_tariff_connector_fk FOREIGN KEY (connector_tariff_id) REFERENCES public.connector_tariffs(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.charging_session_tariffs
    ADD CONSTRAINT dg_session_tariff_station_fk FOREIGN KEY (station_tariff_id) REFERENCES public.station_tariffs(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.ocpp_charger_credentials
    ADD CONSTRAINT ocpp_charger_credentials_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);

ALTER TABLE ONLY public.ocpp_charger_credentials
    ADD CONSTRAINT ocpp_charger_credentials_ocpp_charger_id_fkey FOREIGN KEY (ocpp_charger_id) REFERENCES public.ocpp_chargers(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.ocpp_charger_credentials
    ADD CONSTRAINT ocpp_charger_credentials_revoked_by_fkey FOREIGN KEY (revoked_by) REFERENCES public.users(id);

CREATE INDEX dg_charger_tariff_actor_idx ON public.charger_tariffs USING btree (created_by);

CREATE INDEX dg_charger_tariff_charger_idx ON public.charger_tariffs USING btree (charger_id);

CREATE INDEX dg_charger_tariff_tariff_idx ON public.charger_tariffs USING btree (tariff_id);

CREATE UNIQUE INDEX dg_ocpp_identity_unique_idx ON public.ocpp_chargers USING btree (identity) WHERE (identity IS NOT NULL);

CREATE UNIQUE INDEX dg_ocpp_one_active_credential_idx ON public.ocpp_charger_credentials USING btree (ocpp_charger_id) WHERE (revoked_at IS NULL);

GRANT CREATE ON SCHEMA public TO dgcharge_inventory_owner;

CREATE FUNCTION public.dg_block_default_tariff_insert() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$
BEGIN
    RAISE EXCEPTION
        'Station and charger default rates are disabled'
        USING ERRCODE = '55000';
END
$$;


ALTER FUNCTION public.dg_block_default_tariff_insert() OWNER TO postgres;

CREATE FUNCTION public.dg_ocpp_credential_signed(a uuid, sid uuid, exp bigint, sig text, nonce uuid, target uuid, payload jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $_$
DECLARE
    op text;
    permission_name text;
    message text;
    ch public.chargers%ROWTYPE;
    oc public.ocpp_chargers%ROWTYPE;
    active_id uuid;
    active_version integer;
    last_version integer;
    next_version integer;
    new_type text;
    supplied_hash text;
    before_state jsonb;
    after_state jsonb;
    revision text;
    allowed_fields text[];
BEGIN
    IF a IS NULL
       OR sid IS NULL
       OR exp IS NULL
       OR sig IS NULL
       OR nonce IS NULL
       OR target IS NULL
       OR jsonb_typeof(payload)
          IS DISTINCT FROM 'object'
       OR octet_length(payload::text) > 4096
    THEN
        RAISE EXCEPTION 'Invalid credential request'
            USING ERRCODE = '22023';
    END IF;

    op := payload->>'operation';

    CASE op
        WHEN 'view' THEN
            permission_name := 'ocpp.credential.view';
            allowed_fields := ARRAY['operation'];

        WHEN 'classify' THEN
            permission_name := 'ocpp.identity.update';
            allowed_fields := ARRAY[
                'operation',
                'device_type',
                'expected_revision'
            ];

        WHEN 'generate' THEN
            permission_name := 'ocpp.credential.generate';
            allowed_fields := ARRAY[
                'operation',
                'password_hash',
                'expected_revision'
            ];

        WHEN 'rotate' THEN
            permission_name := 'ocpp.credential.rotate';
            allowed_fields := ARRAY[
                'operation',
                'password_hash',
                'expected_revision'
            ];

        WHEN 'revoke' THEN
            permission_name := 'ocpp.credential.revoke';
            allowed_fields := ARRAY[
                'operation',
                'expected_revision'
            ];

        ELSE
            RAISE EXCEPTION 'Unsupported operation'
                USING ERRCODE = '22023';
    END CASE;

    IF NOT (payload ?& allowed_fields)
       OR EXISTS (
           SELECT 1
           FROM jsonb_object_keys(payload) AS k
           WHERE NOT (k = ANY(allowed_fields))
       )
    THEN
        RAISE EXCEPTION 'Invalid request fields'
            USING ERRCODE = '22023';
    END IF;

    message :=
        'inventory:ocpp.credential'
        || '|' || a
        || '|' || sid
        || '|' || exp
        || '|' || nonce
        || '|' || target
        || '|' || encode(
            extensions.digest(
                convert_to(payload::text, 'UTF8'),
                'sha256'
            ),
            'hex'
        );

    PERFORM dg_financial_private.verify_inventory(
        a, sid, exp, sig, message
    );

    -- Lock order: charger -> OCPP identity -> credential.

    SELECT *
    INTO ch
    FROM public.chargers
    WHERE id = target
      AND deleted_at IS NULL
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Charger not found'
            USING ERRCODE = 'P0002';
    END IF;

    SELECT *
    INTO oc
    FROM public.ocpp_chargers
    WHERE charger_id = target
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'OCPP identity not found'
            USING ERRCODE = 'P0002';
    END IF;

    -- Revalidate signed request after acquiring locks.

    PERFORM dg_financial_private.verify_inventory(
        a, sid, exp, sig, message
    );

    IF NOT EXISTS (
        SELECT 1
        FROM public.user_sessions s
        JOIN public.users u
            ON u.id = s.user_id
        JOIN public.account_memberships m
            ON m.account_id = u.id
            AND m.account_type = s.account_type
        JOIN public.account_identities i
            ON i.id = u.id
        WHERE s.id = sid
          AND s.user_id = a
          AND s.account_type = 'application_user'
          AND s.revoked_at IS NULL
          AND s.expires_at > clock_timestamp()
          AND u.status = 'active'
          AND u.deleted_at IS NULL
          AND m.status = 'active'
          AND i.status = 'active'
          AND i.deleted_at IS NULL
    ) THEN
        RAISE EXCEPTION 'Access denied'
            USING ERRCODE = '42501';
    END IF;


    -- Effective permissions: role grant or allow,
    -- with explicit deny taking precedence.

    IF EXISTS (
        SELECT 1
        FROM unnest(ARRAY[
            'charger.view',
            'ocpp.identity.view',
            'ocpp.credential.view',
            permission_name
        ]) AS required(code)
        WHERE NOT EXISTS (
            SELECT 1
            FROM public.permissions p
            WHERE p.permission_code = required.code
              AND (
                  EXISTS (
                      SELECT 1
                      FROM public.user_roles ur
                      JOIN public.roles r
                          ON r.id = ur.role_id
                      JOIN public.role_permissions rp
                          ON rp.role_id = r.id
                      WHERE ur.user_id = a
                        AND ur.account_type = 'application_user'
                        AND r.status = 'active'
                        AND rp.permission_id = p.id
                        AND (
                            ur.expires_at IS NULL
                            OR ur.expires_at > clock_timestamp()
                        )
                  )
                  OR EXISTS (
                      SELECT 1
                      FROM public.user_permission_overrides o
                      WHERE o.user_id = a
                        AND o.account_type = 'application_user'
                        AND o.permission_id = p.id
                        AND lower(o.effect) = 'allow'
                        AND (
                            o.expires_at IS NULL
                            OR o.expires_at > clock_timestamp()
                        )
                  )
              )
              AND NOT EXISTS (
                  SELECT 1
                  FROM public.user_permission_overrides o
                  WHERE o.user_id = a
                    AND o.account_type = 'application_user'
                    AND o.permission_id = p.id
                    AND lower(o.effect) = 'deny'
                    AND (
                        o.expires_at IS NULL
                        OR o.expires_at > clock_timestamp()
                    )
              )
        )
    ) THEN
        RAISE EXCEPTION 'Permission denied'
            USING ERRCODE = '42501';
    END IF;

    SELECT id, credential_version
    INTO active_id, active_version
    FROM public.ocpp_charger_credentials
    WHERE ocpp_charger_id = oc.id
      AND revoked_at IS NULL;

    SELECT coalesce(max(credential_version), 0)
    INTO last_version
    FROM public.ocpp_charger_credentials
    WHERE ocpp_charger_id = oc.id;

    before_state := jsonb_build_object(
        'charger_id', target,
        'ocpp_charger_id', oc.id,
        'identity', oc.identity,
        'device_type', oc.device_type,
        'manual_status', ch.manual_status,
        'connection_status', oc.connection_status,
        'active_credential', active_id IS NOT NULL,
        'active_version', active_version,
        'last_version', last_version,
        'identity_updated_at', oc.updated_at,
        'charger_updated_at', ch.updated_at
    );

    revision := encode(
        extensions.digest(
            convert_to(before_state::text, 'UTF8'),
            'sha256'
        ),
        'hex'
    );

    IF op <> 'view' THEN
        IF (payload->>'expected_revision')
           IS DISTINCT FROM revision
        THEN
            RAISE EXCEPTION 'Credential configuration changed'
                USING ERRCODE = '40001';
        END IF;

        IF ch.manual_status IS DISTINCT FROM 'disabled'
           OR oc.connection_status IS DISTINCT FROM 'disconnected'
        THEN
            RAISE EXCEPTION 'Charger must be disabled and disconnected'
                USING ERRCODE = '55000';
        END IF;

        IF EXISTS (
            SELECT 1
            FROM public.charging_sessions
            WHERE charger_id = target
              AND lower(session_status) IN (
                  'starting',
                  'preparing',
                  'charging',
                  'suspended',
                  'finishing'
              )
        ) OR EXISTS (
            SELECT 1
            FROM public.reservations
            WHERE charger_id = target
              AND lower(reservation_status) IN (
                  'pending',
                  'confirmed',
                  'arrived',
                  'charging'
              )
        ) THEN
            RAISE EXCEPTION 'Charger is busy'
                USING ERRCODE = '55000';
        END IF;
    END IF;

    IF op IN ('classify', 'generate', 'rotate') THEN
        IF oc.identity IS NULL
           OR oc.identity !~ '^[A-Za-z0-9._-]{1,128}$'
           OR NOT EXISTS (
               SELECT 1
               FROM public.ocpp_protocol_versions p
               WHERE p.id = oc.protocol_version_id
                 AND p.is_enabled = true
                 AND p.protocol_code IN ('1.6J', '2.0.1')
                 AND p.protocol_code = ch.ocpp_version
           )
        THEN
            RAISE EXCEPTION 'Invalid OCPP configuration'
                USING ERRCODE = '55000';
        END IF;
    END IF;

    IF op = 'classify' THEN
        new_type := payload->>'device_type';

        IF new_type IS NULL
           OR new_type NOT IN ('physical', 'simulator')
        THEN
            RAISE EXCEPTION 'Invalid device type'
                USING ERRCODE = '22023';
        END IF;

        IF active_id IS NOT NULL
           OR new_type = oc.device_type
        THEN
            RAISE EXCEPTION 'Classification change not allowed'
                USING ERRCODE = '55000';
        END IF;
    END IF;

    IF op IN ('generate', 'rotate') THEN
        IF oc.device_type NOT IN ('physical', 'simulator') THEN
            RAISE EXCEPTION 'Device classification required'
                USING ERRCODE = '55000';
        END IF;

        supplied_hash := payload->>'password_hash';

        IF supplied_hash IS NULL
           OR length(supplied_hash) NOT BETWEEN 60 AND 512
           OR supplied_hash !~
              '^\$argon2id\$v=19\$m=[0-9]+,t=[0-9]+,p=[0-9]+\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$'
        THEN
            RAISE EXCEPTION 'Invalid credential hash format'
                USING ERRCODE = '22023';
        END IF;

        IF op = 'generate' AND active_id IS NOT NULL THEN
            RAISE EXCEPTION 'Active credential already exists'
                USING ERRCODE = '55000';
        END IF;
    END IF;

    IF op IN ('rotate', 'revoke')
       AND active_id IS NULL
    THEN
        RAISE EXCEPTION 'No active credential'
            USING ERRCODE = '55000';
    END IF;

    PERFORM dg_financial_private.verify_inventory(
        a, sid, exp, sig, message
    );

    INSERT INTO public.dg_inventory_nonces (
        actor_id, nonce, expires_at
    )
    VALUES (a, nonce, to_timestamp(exp))
    ON CONFLICT DO NOTHING;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Request replay rejected'
            USING ERRCODE = '42501';
    END IF;

    IF op = 'classify' THEN
        UPDATE public.ocpp_chargers
        SET device_type = new_type,
            updated_at = clock_timestamp()
        WHERE id = oc.id;

    ELSIF op IN ('rotate', 'revoke') THEN
        UPDATE public.ocpp_charger_credentials
        SET revoked_by = a,
            revoked_at = clock_timestamp()
        WHERE id = active_id
          AND revoked_at IS NULL;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Credential state changed'
                USING ERRCODE = '40001';
        END IF;
    END IF;

    IF op IN ('generate', 'rotate') THEN
        next_version := last_version + 1;

        INSERT INTO public.ocpp_charger_credentials (
            ocpp_charger_id,
            password_hash,
            credential_version,
            created_by
        )
        VALUES (
            oc.id,
            supplied_hash,
            next_version,
            a
        );
    END IF;

    SELECT *
    INTO oc
    FROM public.ocpp_chargers
    WHERE id = oc.id;

    SELECT id, credential_version
    INTO active_id, active_version
    FROM public.ocpp_charger_credentials
    WHERE ocpp_charger_id = oc.id
      AND revoked_at IS NULL;

    SELECT coalesce(max(credential_version), 0)
    INTO last_version
    FROM public.ocpp_charger_credentials
    WHERE ocpp_charger_id = oc.id;

    after_state := jsonb_build_object(
        'charger_id', target,
        'ocpp_charger_id', oc.id,
        'identity', oc.identity,
        'device_type', oc.device_type,
        'manual_status', ch.manual_status,
        'connection_status', oc.connection_status,
        'active_credential', active_id IS NOT NULL,
        'active_version', active_version,
        'last_version', last_version,
        'identity_updated_at', oc.updated_at,
        'charger_updated_at', ch.updated_at
    );

    IF op <> 'view' THEN
        INSERT INTO public.audit_logs (
            actor_user_id,
            action,
            entity_type,
            entity_id,
            old_values,
            new_values
        )
        VALUES (
            a,
            'ocpp.credential.' || op,
            'ocpp_chargers',
            oc.id,
            before_state,
            after_state
        );
    END IF;

    RETURN after_state || jsonb_build_object(
        'revision',
        encode(
            extensions.digest(
                convert_to(after_state::text, 'UTF8'),
                'sha256'
            ),
            'hex'
        )
    );
END;
$_$;


ALTER FUNCTION public.dg_ocpp_credential_signed(a uuid, sid uuid, exp bigint, sig text, nonce uuid, target uuid, payload jsonb) OWNER TO dgcharge_inventory_owner;

CREATE FUNCTION public.dg_protect_session_tariff() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$
BEGIN
    RAISE EXCEPTION
        'Charging session tariff snapshots are immutable'
        USING ERRCODE = '55000';
END;
$$;


ALTER FUNCTION public.dg_protect_session_tariff() OWNER TO postgres;

CREATE FUNCTION public.dg_protect_tariff_assignment() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION
            'Tariff assignment history cannot be deleted'
            USING ERRCODE = '55000';
    END IF;

    IF (to_jsonb(NEW) - 'effective_to')
       IS DISTINCT FROM
       (to_jsonb(OLD) - 'effective_to')
    THEN
        RAISE EXCEPTION
            'Assignment identity and start time are immutable'
            USING ERRCODE = '55000';
    END IF;

    IF NEW.effective_to IS NULL
       OR NEW.effective_to <= OLD.effective_from
       OR NEW.effective_to < transaction_timestamp()
       OR (
           OLD.effective_to IS NOT NULL
           AND NEW.effective_to >= OLD.effective_to
       )
    THEN
        RAISE EXCEPTION
            'Invalid assignment closure'
            USING ERRCODE = '55000';
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION public.dg_protect_tariff_assignment() OWNER TO postgres;

CREATE FUNCTION public.dg_protect_tariff_master() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN

        IF NEW.id IS DISTINCT FROM OLD.id
           OR NEW.tariff_code IS DISTINCT FROM OLD.tariff_code
           OR NEW.price_per_kwh IS DISTINCT FROM OLD.price_per_kwh
           OR NEW.currency_code IS DISTINCT FROM OLD.currency_code
           OR NEW.created_by IS DISTINCT FROM OLD.created_by
           OR NEW.created_at IS DISTINCT FROM OLD.created_at
        THEN
            RAISE EXCEPTION
                'Immutable tariff fields cannot be changed. Create a new tariff.'
                USING ERRCODE = '55000';
        END IF;

        IF NEW.status IS DISTINCT FROM OLD.status
           AND NEW.status = 'inactive'
        THEN
            IF EXISTS (
                SELECT 1
                FROM public.station_tariffs
                WHERE tariff_id = OLD.id
                  AND (
                      effective_to IS NULL
                      OR effective_to > statement_timestamp()
                  )
            ) OR EXISTS (
                SELECT 1
                FROM public.charger_tariffs
                WHERE tariff_id = OLD.id
                  AND (
                      effective_to IS NULL
                      OR effective_to > statement_timestamp()
                  )
            ) OR EXISTS (
                SELECT 1
                FROM public.connector_tariffs
                WHERE tariff_id = OLD.id
                  AND (
                      effective_to IS NULL
                      OR effective_to > statement_timestamp()
                  )
            ) THEN
                RAISE EXCEPTION
                    'Tariff has current or future assignments'
                    USING ERRCODE = '55000';
            END IF;
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN

        IF EXISTS (
            SELECT 1 FROM public.station_tariffs
            WHERE tariff_id = OLD.id
        ) OR EXISTS (
            SELECT 1 FROM public.charger_tariffs
            WHERE tariff_id = OLD.id
        ) OR EXISTS (
            SELECT 1 FROM public.connector_tariffs
            WHERE tariff_id = OLD.id
        ) THEN
            RAISE EXCEPTION
                'Assigned tariff history cannot be deleted'
                USING ERRCODE = '55000';
        END IF;

        RETURN OLD;
    END IF;

    RAISE EXCEPTION 'Unsupported tariff operation';
END;
$$;


ALTER FUNCTION public.dg_protect_tariff_master() OWNER TO postgres;

CREATE FUNCTION public.dg_resolve_effective_tariff(p_connector_id uuid, p_at timestamp with time zone DEFAULT statement_timestamp()) RETURNS TABLE(tariff_id uuid, tariff_code text, tariff_name text, price_per_kwh bigint, currency_code text, source_type text, assignment_id uuid, station_id uuid, charger_id uuid, connector_id uuid, effective_from timestamp with time zone, effective_to timestamp with time zone, resolved_at timestamp with time zone)
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$

    WITH resource AS (
        SELECT
            c.id AS connector_id,
            ch.id AS charger_id,
            s.id AS station_id
        FROM public.connectors c
        JOIN public.chargers ch
            ON ch.id = c.charger_id
        JOIN public.stations s
            ON s.id = ch.station_id
        WHERE c.id = p_connector_id
          AND ch.deleted_at IS NULL
          AND s.deleted_at IS NULL
          AND p_at IS NOT NULL
    ),

    candidates AS (
        SELECT
            1 AS priority,
            'connector'::text AS source_type,
            ct.id AS assignment_id,
            ct.tariff_id,
            ct.effective_from,
            ct.effective_to
        FROM resource r
        JOIN public.connector_tariffs ct
            ON ct.connector_id = r.connector_id
        WHERE ct.effective_from <= p_at
          AND (
              ct.effective_to IS NULL
              OR p_at < ct.effective_to
          )

        UNION ALL

        SELECT
            2,
            'charger'::text,
            cht.id,
            cht.tariff_id,
            cht.effective_from,
            cht.effective_to
        FROM resource r
        JOIN public.charger_tariffs cht
            ON cht.charger_id = r.charger_id
        WHERE cht.effective_from <= p_at
          AND (
              cht.effective_to IS NULL
              OR p_at < cht.effective_to
          )

        UNION ALL

        SELECT
            3,
            'station'::text,
            st.id,
            st.tariff_id,
            st.effective_from,
            st.effective_to
        FROM resource r
        JOIN public.station_tariffs st
            ON st.station_id = r.station_id
        WHERE st.effective_from <= p_at
          AND (
              st.effective_to IS NULL
              OR p_at < st.effective_to
          )
    ),

    selected AS (
        SELECT *
        FROM candidates
        -- DGCHARGE_CONNECTOR_ONLY_V1
        WHERE source_type = 'connector'
           OR p_at < '2026-12-29 08:46:32.173362+00'::timestamptz
        ORDER BY priority
        LIMIT 1
    )

    SELECT
        t.id,
        t.tariff_code::text,
        t.tariff_name::text,
        t.price_per_kwh::bigint,
        t.currency_code::text,
        x.source_type,
        x.assignment_id,
        r.station_id,
        r.charger_id,
        r.connector_id,
        x.effective_from,
        x.effective_to,
        p_at
    FROM selected x
    JOIN public.tariffs t
        ON t.id = x.tariff_id
    CROSS JOIN resource r
    WHERE t.status = 'active';

$$;


ALTER FUNCTION public.dg_resolve_effective_tariff(p_connector_id uuid, p_at timestamp with time zone) OWNER TO postgres;

CREATE FUNCTION public.dg_tariff_direct_rate_signed(a uuid, sid uuid, exp bigint, sig text, nonce uuid, target uuid, payload jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    SET "TimeZone" TO 'UTC'
    AS $_$
DECLARE
 permission_name text:='tariff.update'; message text; scope_name text; table_name text; resource_column text; audit_entity text;
 resource_id uuid; resource_exists boolean; future_exists boolean; assignment_count bigint; current_assignment jsonb; before_state jsonb; revision text;
 mutation_time timestamptz; rate_value numeric; item jsonb; states jsonb:='[]'; results jsonb:='[]'; selected_tariff uuid; new_assignment jsonb; old_rate numeric; old_status text; changed integer:=0; skipped integer:=0;
BEGIN
 IF a IS NULL OR sid IS NULL OR exp IS NULL OR sig IS NULL OR nonce IS NULL OR target IS NULL OR jsonb_typeof(payload) IS DISTINCT FROM 'object' OR octet_length(payload::text)>65536 THEN RAISE EXCEPTION 'Invalid request' USING ERRCODE='22023'; END IF;
 IF NOT (payload ?& ARRAY['scope','price_per_kwh','items','confirm']) OR (payload - ARRAY['scope','price_per_kwh','items','confirm']) <> '{}'::jsonb OR payload->'confirm' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(payload->'price_per_kwh') IS DISTINCT FROM 'number' OR jsonb_typeof(payload->'items') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid fields' USING ERRCODE='22023'; END IF;
 scope_name:=payload->>'scope';


    -- DGCHARGE_CONNECTOR_ONLY_V1

    IF scope_name IS DISTINCT FROM 'connector'
       OR jsonb_array_length(payload->'items')
          IS DISTINCT FROM 1
    THEN
        RAISE EXCEPTION
            'Exactly one connector is required'
            USING ERRCODE = '22023';
    END IF;

 rate_value:=(payload->>'price_per_kwh')::numeric;
 IF scope_name IS NULL OR scope_name NOT IN ('station','charger','connector') OR rate_value NOT BETWEEN 1 AND 9999999999 OR rate_value<>trunc(rate_value) OR jsonb_array_length(payload->'items') NOT BETWEEN 1 AND 100 OR (scope_name<>'connector' AND jsonb_array_length(payload->'items')<>1) THEN RAISE EXCEPTION 'Invalid scope, rate or count' USING ERRCODE='22023'; END IF;
 message:='inventory:tariff.direct_rate|'||a||'|'||sid||'|'||exp||'|'||nonce||'|'||target||'|'||encode(extensions.digest(convert_to(payload::text,'UTF8'),'sha256'),'hex');
 PERFORM dg_financial_private.verify_inventory(a,sid,exp,sig,message);
 PERFORM pg_advisory_xact_lock(731047,303);
 PERFORM dg_financial_private.verify_inventory(a,sid,exp,sig,message);
     IF NOT EXISTS (
         SELECT 1
         FROM public.user_sessions s
         JOIN public.users u
             ON u.id = s.user_id
         JOIN public.account_memberships m
             ON m.account_id = u.id
            AND m.account_type = s.account_type
         JOIN public.account_identities i
             ON i.id = u.id
         WHERE s.id = sid
           AND s.user_id = a
           AND s.account_type = 'application_user'
           AND s.revoked_at IS NULL
           AND s.expires_at > clock_timestamp()
           AND u.status = 'active'
           AND u.deleted_at IS NULL
           AND m.status = 'active'
           AND i.status = 'active'
           AND i.deleted_at IS NULL
     ) THEN
         RAISE EXCEPTION 'Access denied'
             USING ERRCODE = '42501';
     END IF;


     IF EXISTS (
         SELECT 1
         FROM unnest(ARRAY[
             'tariff.view',permission_name
         ]) AS required(code)
         WHERE NOT EXISTS (
             SELECT 1
             FROM public.permissions p
             WHERE p.permission_code = required.code
               AND (
                   EXISTS (
                       SELECT 1
                       FROM public.user_roles ur
                       JOIN public.roles r
                           ON r.id = ur.role_id
                       JOIN public.role_permissions rp
                           ON rp.role_id = r.id
                       WHERE ur.user_id = a
                         AND ur.account_type =
                             'application_user'
                         AND r.status = 'active'
                         AND rp.permission_id = p.id
                         AND (
                             ur.expires_at IS NULL
                             OR ur.expires_at >
                                 clock_timestamp()
                         )
                   )
                   OR EXISTS (
                       SELECT 1
                       FROM public.user_permission_overrides o
                       WHERE o.user_id = a
                         AND o.account_type =
                             'application_user'
                         AND o.permission_id = p.id
                         AND lower(o.effect) = 'allow'
                         AND (
                             o.expires_at IS NULL
                             OR o.expires_at >
                                 clock_timestamp()
                         )
                   )
               )
               AND NOT EXISTS (
                   SELECT 1
                   FROM public.user_permission_overrides o
                   WHERE o.user_id = a
                     AND o.account_type =
                         'application_user'
                     AND o.permission_id = p.id
                     AND lower(o.effect) = 'deny'
                     AND (
                         o.expires_at IS NULL
                         OR o.expires_at >
                             clock_timestamp()
                     )
               )
         )
     ) THEN
         RAISE EXCEPTION 'Tariff permission denied'
             USING ERRCODE = '42501';
     END IF;


 mutation_time:=clock_timestamp();
 FOR item IN SELECT value FROM jsonb_array_elements(payload->'items') LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR NOT (item ?& ARRAY['resource_id','expected_revision']) OR (item - ARRAY['resource_id','expected_revision']) <> '{}'::jsonb OR jsonb_typeof(item->'resource_id') IS DISTINCT FROM 'string' OR jsonb_typeof(item->'expected_revision') IS DISTINCT FROM 'string' OR (item->>'expected_revision') !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Invalid item' USING ERRCODE='22023'; END IF;
  resource_id:=(item->>'resource_id')::uuid;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(states) x WHERE (x->>'resource_id')::uuid=resource_id) THEN RAISE EXCEPTION 'Duplicate resource' USING ERRCODE='22023'; END IF;
         CASE scope_name
             WHEN 'station' THEN
                 table_name := 'station_tariffs';
                 resource_column := 'station_id';

                 SELECT EXISTS (
                     SELECT 1
                     FROM public.stations
                     WHERE id = resource_id
                       AND deleted_at IS NULL
                 ) INTO resource_exists;

             WHEN 'charger' THEN
                 table_name := 'charger_tariffs';
                 resource_column := 'charger_id';

                 SELECT EXISTS (
                     SELECT 1
                     FROM public.chargers ch
                     JOIN public.stations s
                         ON s.id = ch.station_id
                     WHERE ch.id = resource_id
                       AND ch.deleted_at IS NULL
                       AND s.deleted_at IS NULL
                 ) INTO resource_exists;

             WHEN 'connector' THEN
                 table_name := 'connector_tariffs';
                 resource_column := 'connector_id';

                 SELECT EXISTS (
                     SELECT 1
                     FROM public.connectors c
                     JOIN public.chargers ch
                         ON ch.id = c.charger_id
                     JOIN public.stations s
                         ON s.id = ch.station_id
                     WHERE c.id = resource_id
                       AND ch.deleted_at IS NULL
                       AND s.deleted_at IS NULL
                 ) INTO resource_exists;
         END CASE;

         IF resource_exists IS NOT TRUE THEN
             RAISE EXCEPTION 'Resource not found'
                 USING ERRCODE = 'P0002';
         END IF;

         audit_entity := table_name;

         EXECUTE format(
             'SELECT to_jsonb(x)
              FROM public.%I x
              WHERE %I = $1
                AND effective_from <= $2
                AND (
                    effective_to IS NULL
                    OR effective_to > $2
                )',
             table_name,resource_column
         )
         INTO current_assignment
         USING resource_id,mutation_time;

         EXECUTE format(
             'SELECT EXISTS (
                 SELECT 1 FROM public.%I
                 WHERE %I = $1
                   AND effective_from > $2
             )',
             table_name,resource_column
         )
         INTO future_exists
         USING resource_id,mutation_time;

         EXECUTE format(
             'SELECT count(*)
              FROM public.%I
              WHERE %I = $1',
             table_name,resource_column
         )
         INTO assignment_count
         USING resource_id;

         before_state := jsonb_build_object(
             'scope',scope_name,
             'resource_id',resource_id,
             'current_assignment',current_assignment,
             'future_assignment_exists',future_exists,
             'assignment_count',assignment_count
         );


  revision:=encode(extensions.digest(convert_to(before_state::text,'UTF8'),'sha256'),'hex');
  IF revision IS DISTINCT FROM item->>'expected_revision' THEN RAISE EXCEPTION 'Stale revision' USING ERRCODE='40001'; END IF;
  IF future_exists THEN RAISE EXCEPTION 'Future assignment exists' USING ERRCODE='55000'; END IF;
  states:=states||jsonb_build_array(before_state);
 END LOOP;
 PERFORM dg_financial_private.verify_inventory(a,sid,exp,sig,message);
 INSERT INTO public.dg_inventory_nonces(actor_id,nonce,expires_at) VALUES(a,nonce,to_timestamp(exp)) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RAISE EXCEPTION 'Replay rejected' USING ERRCODE='42501'; END IF;
 FOR before_state IN SELECT value FROM jsonb_array_elements(states) LOOP
  resource_id:=(before_state->>'resource_id')::uuid;
  current_assignment:=NULLIF(before_state->'current_assignment','null'::jsonb);
  SELECT price_per_kwh,status INTO old_rate,old_status FROM public.tariffs WHERE id=(current_assignment->>'tariff_id')::uuid;
  IF old_rate=rate_value AND old_status='active' THEN
   skipped:=skipped+1; results:=results||jsonb_build_array(jsonb_build_object('resource_id',resource_id,'changed',false)); CONTINUE;
  END IF;
  IF selected_tariff IS NULL THEN
   SELECT id INTO selected_tariff FROM public.tariffs WHERE status='active' AND currency_code='MMK' AND price_per_kwh=rate_value AND tariff_code LIKE 'AUTO-RATE-%' ORDER BY id LIMIT 1;
   IF selected_tariff IS NULL THEN
    selected_tariff:=gen_random_uuid();
    INSERT INTO public.tariffs(id,tariff_code,tariff_name,currency_code,price_per_kwh,status,description,created_by,created_at,updated_at) VALUES(selected_tariff,'AUTO-RATE-'||replace(selected_tariff::text,'-',''),'Rate '||trunc(rate_value)::text||' MMK/kWh','MMK',rate_value,'active','Automatic direct rate',a,mutation_time,mutation_time);
    INSERT INTO public.audit_logs(actor_user_id,action,entity_type,entity_id,old_values,new_values) VALUES(a,'tariff.auto_create','tariffs',selected_tariff,NULL,jsonb_build_object('price_per_kwh',rate_value,'request_id',target));
   END IF;
  END IF;
  IF current_assignment IS NOT NULL THEN
   EXECUTE format('UPDATE public.%I SET effective_to=$1 WHERE id=$2',table_name) USING mutation_time,(current_assignment->>'id')::uuid;
   GET DIAGNOSTICS assignment_count = ROW_COUNT;
   IF assignment_count<>1 THEN RAISE EXCEPTION 'Assignment closure failed' USING ERRCODE='40001'; END IF;
  END IF;
  EXECUTE format('INSERT INTO public.%I(%I,tariff_id,effective_from,effective_to,created_by,created_at) VALUES($1,$2,$3,NULL,$4,$3) RETURNING to_jsonb(%I)',table_name,resource_column,table_name) INTO new_assignment USING resource_id,selected_tariff,mutation_time,a;
  INSERT INTO public.audit_logs(actor_user_id,action,entity_type,entity_id,old_values,new_values) VALUES(a,'tariff.direct_rate',table_name,resource_id,before_state||jsonb_build_object('price_per_kwh',old_rate),jsonb_build_object('current_assignment',new_assignment,'price_per_kwh',rate_value,'request_id',target,'effective_at',mutation_time));
  changed:=changed+1; results:=results||jsonb_build_array(jsonb_build_object('resource_id',resource_id,'changed',true,'assignment_id',new_assignment->>'id'));
 END LOOP;
 RETURN jsonb_build_object('request_id',target,'scope',scope_name,'changed',changed,'skipped',skipped,'items',results,'effective_at',mutation_time);
END;
$_$;


ALTER FUNCTION public.dg_tariff_direct_rate_signed(a uuid, sid uuid, exp bigint, sig text, nonce uuid, target uuid, payload jsonb) OWNER TO dgcharge_inventory_owner;

CREATE FUNCTION public.dg_tariff_signed(a uuid, sid uuid, exp bigint, sig text, nonce uuid, target uuid, payload jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    SET "TimeZone" TO 'UTC'
    AS $_$
DECLARE
    op text;
    permission_name text;
    message text;
    allowed_fields text[];
    scope_name text;
    table_name text;
    resource_column text;

    before_state jsonb;
    after_state jsonb;
    revision text;

    tariff_code_value text;
    tariff_name_value text;
    description_value text;
    rate_value numeric;
    selected_tariff uuid;

    current_assignment jsonb;
    new_assignment jsonb;
    assignment_id uuid;
    assignment_count bigint;

    resource_exists boolean;
    future_exists boolean;
    mutation_time timestamptz;
    audit_entity text;
BEGIN
    IF a IS NULL
       OR sid IS NULL
       OR exp IS NULL
       OR sig IS NULL
       OR nonce IS NULL
       OR target IS NULL
       OR jsonb_typeof(payload)
          IS DISTINCT FROM 'object'
       OR octet_length(payload::text) > 8192
    THEN
        RAISE EXCEPTION 'Invalid tariff request'
            USING ERRCODE = '22023';
    END IF;

    op := payload->>'operation';

    CASE op
        WHEN 'view' THEN
            permission_name := 'tariff.view';
            allowed_fields := ARRAY[
                'operation','scope'
            ];

        WHEN 'create' THEN
            permission_name := 'tariff.create';
            allowed_fields := ARRAY[
                'operation','scope',
                'tariff_code','tariff_name',
                'price_per_kwh','description'
            ];

        WHEN 'edit' THEN
            permission_name := 'tariff.update';
            allowed_fields := ARRAY[
                'operation','scope',
                'tariff_name','description',
                'expected_revision'
            ];

        WHEN 'activate' THEN
            permission_name := 'tariff.update';
            allowed_fields := ARRAY[
                'operation','scope',
                'expected_revision'
            ];

        WHEN 'deactivate' THEN
            permission_name := 'tariff.update';
            allowed_fields := ARRAY[
                'operation','scope',
                'expected_revision'
            ];

        WHEN 'delete' THEN
            permission_name := 'tariff.delete';
            allowed_fields := ARRAY[
                'operation','scope',
                'expected_revision'
            ];

        WHEN 'assign' THEN
            permission_name := 'tariff.update';
            allowed_fields := ARRAY[
                'operation','scope',
                'tariff_id','expected_revision'
            ];

        WHEN 'replace' THEN
            permission_name := 'tariff.update';
            allowed_fields := ARRAY[
                'operation','scope',
                'tariff_id','expected_revision'
            ];

        WHEN 'unassign' THEN
            permission_name := 'tariff.update';
            allowed_fields := ARRAY[
                'operation','scope',
                'expected_revision'
            ];

        ELSE
            RAISE EXCEPTION 'Unsupported tariff operation'
                USING ERRCODE = '22023';
    END CASE;

    IF NOT (payload ?& allowed_fields)
       OR EXISTS (
           SELECT 1
           FROM jsonb_object_keys(payload) AS k
           WHERE NOT (k = ANY(allowed_fields))
       )
    THEN
        RAISE EXCEPTION 'Invalid tariff request fields'
            USING ERRCODE = '22023';
    END IF;

    scope_name := payload->>'scope';


    -- DGCHARGE_CONNECTOR_ONLY_V1

    IF op IN ('assign','replace','unassign')
       AND scope_name IS DISTINCT FROM 'connector'
    THEN
        RAISE EXCEPTION
            'Only connector assignment is supported'
            USING ERRCODE = '22023';
    END IF;



    IF scope_name IS NULL
       OR scope_name NOT IN (
           'master','station','charger','connector'
       )
    THEN
        RAISE EXCEPTION 'Invalid tariff scope'
            USING ERRCODE = '22023';
    END IF;

    IF op IN (
        'create','edit','activate',
        'deactivate','delete'
    ) AND scope_name <> 'master'
    THEN
        RAISE EXCEPTION 'Master scope required'
            USING ERRCODE = '22023';
    END IF;

    IF op IN ('assign','replace','unassign')
       AND scope_name = 'master'
    THEN
        RAISE EXCEPTION 'Resource scope required'
            USING ERRCODE = '22023';
    END IF;

    message :=
        'inventory:tariff.operation'
        || '|' || a
        || '|' || sid
        || '|' || exp
        || '|' || nonce
        || '|' || target
        || '|' || encode(
            extensions.digest(
                convert_to(payload::text,'UTF8'),
                'sha256'
            ),
            'hex'
        );

    PERFORM dg_financial_private.verify_inventory(
        a,sid,exp,sig,message
    );

    -- Serialize all signed tariff operations.

    PERFORM pg_advisory_xact_lock(731047,303);

    PERFORM dg_financial_private.verify_inventory(
        a,sid,exp,sig,message
    );

    IF NOT EXISTS (
        SELECT 1
        FROM public.user_sessions s
        JOIN public.users u
            ON u.id = s.user_id
        JOIN public.account_memberships m
            ON m.account_id = u.id
           AND m.account_type = s.account_type
        JOIN public.account_identities i
            ON i.id = u.id
        WHERE s.id = sid
          AND s.user_id = a
          AND s.account_type = 'application_user'
          AND s.revoked_at IS NULL
          AND s.expires_at > clock_timestamp()
          AND u.status = 'active'
          AND u.deleted_at IS NULL
          AND m.status = 'active'
          AND i.status = 'active'
          AND i.deleted_at IS NULL
    ) THEN
        RAISE EXCEPTION 'Access denied'
            USING ERRCODE = '42501';
    END IF;


    IF EXISTS (
        SELECT 1
        FROM unnest(ARRAY[
            'tariff.view',permission_name
        ]) AS required(code)
        WHERE NOT EXISTS (
            SELECT 1
            FROM public.permissions p
            WHERE p.permission_code = required.code
              AND (
                  EXISTS (
                      SELECT 1
                      FROM public.user_roles ur
                      JOIN public.roles r
                          ON r.id = ur.role_id
                      JOIN public.role_permissions rp
                          ON rp.role_id = r.id
                      WHERE ur.user_id = a
                        AND ur.account_type =
                            'application_user'
                        AND r.status = 'active'
                        AND rp.permission_id = p.id
                        AND (
                            ur.expires_at IS NULL
                            OR ur.expires_at >
                                clock_timestamp()
                        )
                  )
                  OR EXISTS (
                      SELECT 1
                      FROM public.user_permission_overrides o
                      WHERE o.user_id = a
                        AND o.account_type =
                            'application_user'
                        AND o.permission_id = p.id
                        AND lower(o.effect) = 'allow'
                        AND (
                            o.expires_at IS NULL
                            OR o.expires_at >
                                clock_timestamp()
                        )
                  )
              )
              AND NOT EXISTS (
                  SELECT 1
                  FROM public.user_permission_overrides o
                  WHERE o.user_id = a
                    AND o.account_type =
                        'application_user'
                    AND o.permission_id = p.id
                    AND lower(o.effect) = 'deny'
                    AND (
                        o.expires_at IS NULL
                        OR o.expires_at >
                            clock_timestamp()
                    )
              )
        )
    ) THEN
        RAISE EXCEPTION 'Tariff permission denied'
            USING ERRCODE = '42501';
    END IF;

    mutation_time := clock_timestamp();

    IF scope_name = 'master' THEN

        audit_entity := 'tariffs';

        SELECT to_jsonb(t)
        INTO before_state
        FROM public.tariffs t
        WHERE t.id = target;

        IF op = 'create' THEN
            IF before_state IS NOT NULL THEN
                RAISE EXCEPTION 'Tariff already exists'
                    USING ERRCODE = '23505';
            END IF;
        ELSIF before_state IS NULL THEN
            RAISE EXCEPTION 'Tariff not found'
                USING ERRCODE = 'P0002';
        END IF;

    ELSE

        CASE scope_name
            WHEN 'station' THEN
                table_name := 'station_tariffs';
                resource_column := 'station_id';

                SELECT EXISTS (
                    SELECT 1
                    FROM public.stations
                    WHERE id = target
                      AND deleted_at IS NULL
                ) INTO resource_exists;

            WHEN 'charger' THEN
                table_name := 'charger_tariffs';
                resource_column := 'charger_id';

                SELECT EXISTS (
                    SELECT 1
                    FROM public.chargers ch
                    JOIN public.stations s
                        ON s.id = ch.station_id
                    WHERE ch.id = target
                      AND ch.deleted_at IS NULL
                      AND s.deleted_at IS NULL
                ) INTO resource_exists;

            WHEN 'connector' THEN
                table_name := 'connector_tariffs';
                resource_column := 'connector_id';

                SELECT EXISTS (
                    SELECT 1
                    FROM public.connectors c
                    JOIN public.chargers ch
                        ON ch.id = c.charger_id
                    JOIN public.stations s
                        ON s.id = ch.station_id
                    WHERE c.id = target
                      AND ch.deleted_at IS NULL
                      AND s.deleted_at IS NULL
                ) INTO resource_exists;
        END CASE;

        IF resource_exists IS NOT TRUE THEN
            RAISE EXCEPTION 'Resource not found'
                USING ERRCODE = 'P0002';
        END IF;

        audit_entity := table_name;

        EXECUTE format(
            'SELECT to_jsonb(x)
             FROM public.%I x
             WHERE %I = $1
               AND effective_from <= $2
               AND (
                   effective_to IS NULL
                   OR effective_to > $2
               )',
            table_name,resource_column
        )
        INTO current_assignment
        USING target,mutation_time;

        EXECUTE format(
            'SELECT EXISTS (
                SELECT 1 FROM public.%I
                WHERE %I = $1
                  AND effective_from > $2
            )',
            table_name,resource_column
        )
        INTO future_exists
        USING target,mutation_time;

        EXECUTE format(
            'SELECT count(*)
             FROM public.%I
             WHERE %I = $1',
            table_name,resource_column
        )
        INTO assignment_count
        USING target;

        before_state := jsonb_build_object(
            'scope',scope_name,
            'resource_id',target,
            'current_assignment',current_assignment,
            'future_assignment_exists',future_exists,
            'assignment_count',assignment_count
        );

    END IF;

    revision := encode(
        extensions.digest(
            convert_to(
                coalesce(before_state,'null'::jsonb)::text,
                'UTF8'
            ),
            'sha256'
        ),
        'hex'
    );

    IF op NOT IN ('create','view')
       AND (payload->>'expected_revision')
           IS DISTINCT FROM revision
    THEN
        RAISE EXCEPTION 'Tariff configuration changed'
            USING ERRCODE = '40001';
    END IF;

    IF op IN ('create','edit') THEN

        IF jsonb_typeof(payload->'tariff_name')
           IS DISTINCT FROM 'string'
           OR jsonb_typeof(payload->'description')
              NOT IN ('string','null')
        THEN
            RAISE EXCEPTION 'Invalid tariff text'
                USING ERRCODE = '22023';
        END IF;

        tariff_name_value :=
            btrim(payload->>'tariff_name');

        description_value :=
            payload->>'description';

        IF length(tariff_name_value)
           NOT BETWEEN 1 AND 150
           OR length(description_value) > 2000
        THEN
            RAISE EXCEPTION 'Invalid tariff text length'
                USING ERRCODE = '22023';
        END IF;

    END IF;

    IF op = 'create' THEN

        IF jsonb_typeof(payload->'tariff_code')
           IS DISTINCT FROM 'string'
           OR jsonb_typeof(payload->'price_per_kwh')
              IS DISTINCT FROM 'number'
        THEN
            RAISE EXCEPTION 'Invalid tariff code or rate'
                USING ERRCODE = '22023';
        END IF;

        tariff_code_value :=
            upper(btrim(payload->>'tariff_code'));

        rate_value :=
            (payload->>'price_per_kwh')::numeric;

        IF tariff_code_value !~
           '^[A-Z0-9][A-Z0-9._-]{0,49}$'
           OR rate_value <= 0
           OR rate_value <> trunc(rate_value)
           OR rate_value > 9999999999
        THEN
            RAISE EXCEPTION 'Invalid tariff code or rate'
                USING ERRCODE = '22023';
        END IF;

    END IF;

    IF op IN ('assign','replace','unassign') THEN

        IF future_exists THEN
            RAISE EXCEPTION
                'Future assignment requires separate management'
                USING ERRCODE = '55000';
        END IF;

        IF op = 'assign'
           AND current_assignment IS NOT NULL
        THEN
            RAISE EXCEPTION 'Current assignment exists'
                USING ERRCODE = '55000';
        END IF;

        IF op IN ('replace','unassign')
           AND current_assignment IS NULL
        THEN
            RAISE EXCEPTION 'No current assignment'
                USING ERRCODE = '55000';
        END IF;

        IF op IN ('assign','replace') THEN

            IF jsonb_typeof(payload->'tariff_id')
               IS DISTINCT FROM 'string'
            THEN
                RAISE EXCEPTION 'Invalid tariff identifier'
                    USING ERRCODE = '22023';
            END IF;

            selected_tariff :=
                (payload->>'tariff_id')::uuid;

            IF NOT EXISTS (
                SELECT 1
                FROM public.tariffs
                WHERE id = selected_tariff
                  AND status = 'active'
            ) THEN
                RAISE EXCEPTION 'Active tariff required'
                    USING ERRCODE = '55000';
            END IF;

            IF op = 'replace'
               AND selected_tariff =
                   (current_assignment->>'tariff_id')::uuid
            THEN
                RAISE EXCEPTION 'Tariff assignment unchanged'
                    USING ERRCODE = '55000';
            END IF;

        END IF;

    END IF;

    PERFORM dg_financial_private.verify_inventory(
        a,sid,exp,sig,message
    );

    INSERT INTO public.dg_inventory_nonces(
        actor_id,nonce,expires_at
    )
    VALUES(a,nonce,to_timestamp(exp))
    ON CONFLICT DO NOTHING;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Request replay rejected'
            USING ERRCODE = '42501';
    END IF;

    IF op = 'view' THEN
        RETURN before_state || jsonb_build_object(
            'revision',revision
        );
    END IF;

    IF op = 'create' THEN

        INSERT INTO public.tariffs(
            id,tariff_code,tariff_name,
            currency_code,price_per_kwh,
            status,description,created_by,
            created_at,updated_at
        )
        VALUES(
            target,tariff_code_value,tariff_name_value,
            'MMK',rate_value,
            'active',description_value,a,
            mutation_time,mutation_time
        );

    ELSIF op = 'edit' THEN

        IF tariff_name_value IS NOT DISTINCT FROM
           (before_state->>'tariff_name')
           AND description_value IS NOT DISTINCT FROM
           (before_state->>'description')
        THEN
            RAISE EXCEPTION 'Tariff unchanged'
                USING ERRCODE = '55000';
        END IF;

        UPDATE public.tariffs
        SET tariff_name = tariff_name_value,
            description = description_value,
            updated_at = mutation_time
        WHERE id = target;

    ELSIF op IN ('activate','deactivate') THEN

        UPDATE public.tariffs
        SET status = CASE
                WHEN op = 'activate'
                THEN 'active'
                ELSE 'inactive'
            END,
            updated_at = mutation_time
        WHERE id = target
          AND status <> CASE
                WHEN op = 'activate'
                THEN 'active'
                ELSE 'inactive'
            END;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Tariff status unchanged'
                USING ERRCODE = '55000';
        END IF;

    ELSIF op = 'delete' THEN

        DELETE FROM public.tariffs
        WHERE id = target;

    ELSE

        IF op IN ('replace','unassign') THEN

            assignment_id :=
                (current_assignment->>'id')::uuid;

            EXECUTE format(
                'UPDATE public.%I
                 SET effective_to = $1
                 WHERE id = $2',
                table_name
            )
            USING mutation_time,assignment_id;

        END IF;

        IF op IN ('assign','replace') THEN

            EXECUTE format(
                'INSERT INTO public.%I(
                    %I,tariff_id,
                    effective_from,effective_to,
                    created_by,created_at
                 )
                 VALUES($1,$2,$3,NULL,$4,$3)
                 RETURNING to_jsonb(%I)',
                table_name,resource_column,table_name
            )
            INTO new_assignment
            USING target,selected_tariff,mutation_time,a;

        END IF;

    END IF;

    IF scope_name = 'master' THEN

        SELECT to_jsonb(t)
        INTO after_state
        FROM public.tariffs t
        WHERE t.id = target;

    ELSE

        EXECUTE format(
            'SELECT count(*)
             FROM public.%I
             WHERE %I = $1',
            table_name,resource_column
        )
        INTO assignment_count
        USING target;

        after_state := jsonb_build_object(
            'scope',scope_name,
            'resource_id',target,
            'current_assignment',new_assignment,
            'future_assignment_exists',false,
            'assignment_count',assignment_count
        );

    END IF;

    INSERT INTO public.audit_logs(
        actor_user_id,
        action,
        entity_type,
        entity_id,
        old_values,
        new_values
    )
    VALUES(
        a,
        'tariff.' || op,
        audit_entity,
        target,
        before_state,
        after_state
    );

    RETURN coalesce(
        after_state,
        jsonb_build_object(
            'id',target,
            'deleted',true
        )
    ) || jsonb_build_object(
        'operation',op,
        'revision',encode(
            extensions.digest(
                convert_to(
                    coalesce(
                        after_state,'null'::jsonb
                    )::text,
                    'UTF8'
                ),
                'sha256'
            ),
            'hex'
        )
    );
END;
$_$;


ALTER FUNCTION public.dg_tariff_signed(a uuid, sid uuid, exp bigint, sig text, nonce uuid, target uuid, payload jsonb) OWNER TO dgcharge_inventory_owner;

CREATE TRIGGER dg_charger_tariff_connector_only BEFORE INSERT ON public.charger_tariffs FOR EACH ROW EXECUTE FUNCTION public.dg_block_default_tariff_insert();

CREATE TRIGGER dg_charger_tariff_history BEFORE DELETE OR UPDATE ON public.charger_tariffs FOR EACH ROW EXECUTE FUNCTION public.dg_protect_tariff_assignment();

CREATE TRIGGER dg_connector_tariff_history BEFORE DELETE OR UPDATE ON public.connector_tariffs FOR EACH ROW EXECUTE FUNCTION public.dg_protect_tariff_assignment();

CREATE TRIGGER dg_session_tariff_immutable BEFORE DELETE OR UPDATE ON public.charging_session_tariffs FOR EACH ROW EXECUTE FUNCTION public.dg_protect_session_tariff();

CREATE TRIGGER dg_station_tariff_connector_only BEFORE INSERT ON public.station_tariffs FOR EACH ROW EXECUTE FUNCTION public.dg_block_default_tariff_insert();

CREATE TRIGGER dg_station_tariff_history BEFORE DELETE OR UPDATE ON public.station_tariffs FOR EACH ROW EXECUTE FUNCTION public.dg_protect_tariff_assignment();

CREATE TRIGGER dg_tariff_master_protection BEFORE DELETE OR UPDATE ON public.tariffs FOR EACH ROW EXECUTE FUNCTION public.dg_protect_tariff_master();

REVOKE CREATE ON SCHEMA public FROM dgcharge_inventory_owner;

-- Revoke raw write access while preserving the runtime read grants.
REVOKE INSERT, DELETE ON public.tariffs, public.station_tariffs, public.connector_tariffs FROM dgcharge_app;
REVOKE UPDATE(id) ON public.station_tariffs, public.connector_tariffs FROM dgcharge_app;
REVOKE UPDATE(description,status,tariff_name,updated_at) ON public.tariffs FROM dgcharge_app;
REVOKE ALL ON public.charger_tariffs, public.ocpp_charger_credentials FROM PUBLIC, anon, authenticated, service_role;


REVOKE ALL ON FUNCTION public.dg_block_default_tariff_insert() FROM PUBLIC;

REVOKE ALL ON FUNCTION public.dg_ocpp_credential_signed(a uuid, sid uuid, exp bigint, sig text, nonce uuid, target uuid, payload jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dg_ocpp_credential_signed(a uuid, sid uuid, exp bigint, sig text, nonce uuid, target uuid, payload jsonb) TO dgcharge_app;

REVOKE ALL ON FUNCTION public.dg_protect_session_tariff() FROM PUBLIC;

REVOKE ALL ON FUNCTION public.dg_protect_tariff_assignment() FROM PUBLIC;

REVOKE ALL ON FUNCTION public.dg_protect_tariff_master() FROM PUBLIC;

REVOKE ALL ON FUNCTION public.dg_resolve_effective_tariff(p_connector_id uuid, p_at timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dg_resolve_effective_tariff(p_connector_id uuid, p_at timestamp with time zone) TO dgcharge_app;
GRANT ALL ON FUNCTION public.dg_resolve_effective_tariff(p_connector_id uuid, p_at timestamp with time zone) TO dgcharge_inventory_owner;

REVOKE ALL ON FUNCTION public.dg_tariff_direct_rate_signed(a uuid, sid uuid, exp bigint, sig text, nonce uuid, target uuid, payload jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dg_tariff_direct_rate_signed(a uuid, sid uuid, exp bigint, sig text, nonce uuid, target uuid, payload jsonb) TO dgcharge_app;

REVOKE ALL ON FUNCTION public.dg_tariff_signed(a uuid, sid uuid, exp bigint, sig text, nonce uuid, target uuid, payload jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dg_tariff_signed(a uuid, sid uuid, exp bigint, sig text, nonce uuid, target uuid, payload jsonb) TO dgcharge_app;

GRANT SELECT ON TABLE public.charger_tariffs TO dgcharge_app;
GRANT SELECT ON TABLE public.charger_tariffs TO dgcharge_inventory_owner;

GRANT INSERT(charger_id) ON TABLE public.charger_tariffs TO dgcharge_inventory_owner;

GRANT INSERT(tariff_id) ON TABLE public.charger_tariffs TO dgcharge_inventory_owner;

GRANT INSERT(effective_from) ON TABLE public.charger_tariffs TO dgcharge_inventory_owner;

GRANT INSERT(effective_to),UPDATE(effective_to) ON TABLE public.charger_tariffs TO dgcharge_inventory_owner;

GRANT INSERT(created_by) ON TABLE public.charger_tariffs TO dgcharge_inventory_owner;

GRANT INSERT(created_at) ON TABLE public.charger_tariffs TO dgcharge_inventory_owner;

GRANT INSERT(connector_id) ON TABLE public.connector_tariffs TO dgcharge_inventory_owner;

GRANT INSERT(tariff_id) ON TABLE public.connector_tariffs TO dgcharge_inventory_owner;

GRANT INSERT(effective_from) ON TABLE public.connector_tariffs TO dgcharge_inventory_owner;

GRANT INSERT(effective_to),UPDATE(effective_to) ON TABLE public.connector_tariffs TO dgcharge_inventory_owner;

GRANT INSERT(created_by) ON TABLE public.connector_tariffs TO dgcharge_inventory_owner;

GRANT INSERT(created_at) ON TABLE public.connector_tariffs TO dgcharge_inventory_owner;

GRANT SELECT(id) ON TABLE public.ocpp_charger_credentials TO dgcharge_inventory_owner;

GRANT SELECT(ocpp_charger_id),INSERT(ocpp_charger_id) ON TABLE public.ocpp_charger_credentials TO dgcharge_inventory_owner;

GRANT INSERT(password_hash) ON TABLE public.ocpp_charger_credentials TO dgcharge_inventory_owner;

GRANT SELECT(credential_version),INSERT(credential_version) ON TABLE public.ocpp_charger_credentials TO dgcharge_inventory_owner;

GRANT SELECT(created_by),INSERT(created_by) ON TABLE public.ocpp_charger_credentials TO dgcharge_inventory_owner;

GRANT SELECT(created_at) ON TABLE public.ocpp_charger_credentials TO dgcharge_inventory_owner;

GRANT SELECT(revoked_by),UPDATE(revoked_by) ON TABLE public.ocpp_charger_credentials TO dgcharge_inventory_owner;

GRANT SELECT(revoked_at),UPDATE(revoked_at) ON TABLE public.ocpp_charger_credentials TO dgcharge_inventory_owner;

GRANT UPDATE(updated_at) ON TABLE public.ocpp_chargers TO dgcharge_inventory_owner;

GRANT UPDATE(device_type) ON TABLE public.ocpp_chargers TO dgcharge_inventory_owner;

GRANT INSERT(station_id) ON TABLE public.station_tariffs TO dgcharge_inventory_owner;

GRANT INSERT(tariff_id) ON TABLE public.station_tariffs TO dgcharge_inventory_owner;

GRANT INSERT(effective_from) ON TABLE public.station_tariffs TO dgcharge_inventory_owner;

GRANT INSERT(effective_to),UPDATE(effective_to) ON TABLE public.station_tariffs TO dgcharge_inventory_owner;

GRANT INSERT(created_by) ON TABLE public.station_tariffs TO dgcharge_inventory_owner;

GRANT INSERT(created_at) ON TABLE public.station_tariffs TO dgcharge_inventory_owner;

GRANT INSERT(id) ON TABLE public.tariffs TO dgcharge_inventory_owner;

GRANT INSERT(tariff_code) ON TABLE public.tariffs TO dgcharge_inventory_owner;

GRANT INSERT(currency_code) ON TABLE public.tariffs TO dgcharge_inventory_owner;

GRANT INSERT(price_per_kwh) ON TABLE public.tariffs TO dgcharge_inventory_owner;

GRANT INSERT(created_by) ON TABLE public.tariffs TO dgcharge_inventory_owner;

GRANT INSERT(created_at) ON TABLE public.tariffs TO dgcharge_inventory_owner;

GRANT SELECT ON TABLE public.connector_tariffs TO dgcharge_app;

GRANT SELECT ON TABLE public.connector_tariffs TO dgcharge_inventory_owner;

GRANT SELECT ON TABLE public.ocpp_chargers TO dgcharge_inventory_owner;

GRANT SELECT ON TABLE public.station_tariffs TO dgcharge_app;

GRANT SELECT ON TABLE public.station_tariffs TO dgcharge_inventory_owner;

GRANT SELECT ON TABLE public.stations TO dgcharge_inventory_owner;

GRANT SELECT ON TABLE public.tariffs TO dgcharge_app;

GRANT SELECT,DELETE ON TABLE public.tariffs TO dgcharge_inventory_owner;

GRANT INSERT(tariff_name),UPDATE(tariff_name) ON TABLE public.tariffs TO dgcharge_inventory_owner;

GRANT INSERT(status),UPDATE(status) ON TABLE public.tariffs TO dgcharge_inventory_owner;

GRANT INSERT(description),UPDATE(description) ON TABLE public.tariffs TO dgcharge_inventory_owner;

GRANT INSERT(updated_at),UPDATE(updated_at) ON TABLE public.tariffs TO dgcharge_inventory_owner;

-- Add new catalog entries only. Keep every existing role selection and
-- permission override. Main grants the new credential permissions to root.
INSERT INTO public.permissions(permission_code,module_code,action_code,description) VALUES
 ('ocpp.identity.view','ocpp','identity.view','View OCPP identity configuration'),
 ('ocpp.identity.update','ocpp','identity.update','Manage OCPP device classification'),
 ('ocpp.credential.view','ocpp','credential.view','View OCPP credential metadata'),
 ('ocpp.credential.generate','ocpp','credential.generate','Generate OCPP credentials'),
 ('ocpp.credential.rotate','ocpp','credential.rotate','Rotate OCPP credentials'),
 ('ocpp.credential.revoke','ocpp','credential.revoke','Revoke OCPP credentials')
ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO public.role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM public.roles r CROSS JOIN public.permissions p
WHERE r.role_code='root_admin' AND p.permission_code IN (
 'ocpp.identity.view','ocpp.identity.update','ocpp.credential.view',
 'ocpp.credential.generate','ocpp.credential.rotate','ocpp.credential.revoke'
) ON CONFLICT DO NOTHING;

COMMIT;
