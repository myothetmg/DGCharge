-- Driver account identification for existing accounts and local onboarding.
BEGIN;

GRANT SELECT (deactivated_at) ON public.drivers TO dgcharge_iam_owner;
GRANT CREATE ON SCHEMA public TO dgcharge_iam_owner;

CREATE OR REPLACE FUNCTION public.dg_dm02_identify(p text, ip inet)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    driver record;
    matches bigint;
    phone_allowed boolean;
    ip_allowed boolean;
    role_codes text[];
    phone_pattern text[] := ARRAY[p, substr(p, 2), '0' || substr(p, 4)];
BEGIN
    IF p IS NULL OR p !~ '^\+959[0-9]{7,9}$' OR ip IS NULL
        OR masklen(ip) <> (CASE WHEN family(ip) = 4 THEN 32 ELSE 128 END) THEN
        RAISE EXCEPTION 'Invalid input' USING ERRCODE = '22023';
    END IF;

    phone_allowed := public.dg_otp_rate('dm02-identify-phone:' || p, 10);
    ip_allowed := public.dg_otp_rate('dm02-identify-ip:' || host(ip), 100);
    IF NOT phone_allowed OR NOT ip_allowed THEN RETURN 'limit'; END IF;

    SELECT count(*) INTO matches
    FROM public.users
    WHERE regexp_replace(phone, '[ -]', '', 'g') = ANY(phone_pattern);
    IF matches = 0 THEN RETURN 'register'; END IF;
    IF matches <> 1 THEN RETURN 'unavailable'; END IF;

    SELECT u.id, u.status, u.deleted_at, u.password_hash IS NOT NULL AS has_password,
           u.phone_verified_at, d.driver_type, d.driver_status, d.deactivated_at,
           i.status AS identity_status, i.deleted_at AS identity_deleted,
           m.status AS membership_status
    INTO driver
    FROM public.users u
    JOIN public.drivers d ON d.user_id = u.id
    JOIN public.account_identities i ON i.id = u.id
    JOIN public.account_memberships m ON m.account_id = u.id AND m.account_type = 'driver'
    WHERE regexp_replace(u.phone, '[ -]', '', 'g') = ANY(phone_pattern);

    IF NOT FOUND OR driver.deleted_at IS NOT NULL OR driver.identity_deleted IS NOT NULL
        OR driver.deactivated_at IS NOT NULL OR driver.driver_type NOT IN ('individual', 'fleet') THEN
        RETURN 'unavailable';
    END IF;

    SELECT array_agg(DISTINCT r.role_code::text) INTO role_codes
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = driver.id AND r.status = 'active'
        AND (ur.expires_at IS NULL OR ur.expires_at > now());
    IF role_codes IS DISTINCT FROM ARRAY[
        CASE WHEN driver.driver_type = 'fleet' THEN 'fleet_driver' ELSE 'individual_driver' END
    ] THEN RETURN 'unavailable'; END IF;

    IF driver.status = 'active' AND driver.driver_status = 'active'
        AND driver.identity_status = 'active' AND driver.membership_status = 'active'
        AND driver.has_password AND driver.phone_verified_at IS NOT NULL THEN RETURN 'login'; END IF;
    IF driver.status = 'inactive' AND driver.driver_status = 'inactive'
        AND driver.identity_status = 'inactive' AND driver.membership_status = 'inactive'
        AND NOT driver.has_password AND driver.phone_verified_at IS NULL THEN RETURN 'activate'; END IF;
    RETURN 'unavailable';
END
$$;

ALTER FUNCTION public.dg_dm02_identify(text, inet) OWNER TO dgcharge_iam_owner;
REVOKE CREATE ON SCHEMA public FROM dgcharge_iam_owner;
REVOKE ALL ON FUNCTION public.dg_dm02_identify(text, inet) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dg_dm02_identify(text, inet) TO dgcharge_auth_login;

DO $$
BEGIN
    IF NOT has_function_privilege('dgcharge_auth_login', 'public.dg_dm02_identify(text,inet)', 'EXECUTE')
        OR has_function_privilege('dgcharge_app', 'public.dg_dm02_identify(text,inet)', 'EXECUTE') THEN
        RAISE EXCEPTION 'Unexpected driver identify execution privileges';
    END IF;
END
$$;

COMMIT;
