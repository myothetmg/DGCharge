BEGIN;

-- Root may manage every role except root_admin. Admin may manage roles that
-- are not assigned to an administrator, including the built-in operational roles.
CREATE FUNCTION public.dg_role_permissions_replace_signed(
    a uuid, sid uuid, exp bigint, sig text, nonce uuid, target uuid, payload jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog', 'pg_temp'
AS $$
DECLARE
    message text;
    target_code text;
    is_root boolean;
    is_admin boolean;
    current_ids uuid[];
    expected_ids uuid[];
    desired_ids uuid[];
BEGIN
    IF a IS NULL OR sid IS NULL OR exp IS NULL OR sig IS NULL OR nonce IS NULL OR target IS NULL
       OR jsonb_typeof(payload) IS DISTINCT FROM 'object'
       OR jsonb_typeof(payload->'expected_ids') IS DISTINCT FROM 'array'
       OR jsonb_typeof(payload->'permission_ids') IS DISTINCT FROM 'array'
       OR (SELECT count(*) FROM jsonb_object_keys(payload)) <> 2
       OR octet_length(payload::text) > 65536
       OR jsonb_array_length(payload->'expected_ids') > 512
       OR jsonb_array_length(payload->'permission_ids') > 512 THEN
        RAISE EXCEPTION 'Invalid permission matrix' USING ERRCODE='22023';
    END IF;

    IF EXISTS (SELECT 1 FROM jsonb_array_elements((payload->'expected_ids') || (payload->'permission_ids')) AS element
        WHERE jsonb_typeof(element) IS DISTINCT FROM 'string'
           OR (element #>> '{}') !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$') THEN
        RAISE EXCEPTION 'Invalid permission identifier' USING ERRCODE='22023';
    END IF;

    SELECT COALESCE(array_agg(DISTINCT value::uuid ORDER BY value::uuid), ARRAY[]::uuid[])
    INTO expected_ids FROM jsonb_array_elements_text(payload->'expected_ids');
    SELECT COALESCE(array_agg(DISTINCT value::uuid ORDER BY value::uuid), ARRAY[]::uuid[])
    INTO desired_ids FROM jsonb_array_elements_text(payload->'permission_ids');

    message := 'iam.role.permissions.replace|' || a || '|' || sid || '|' || exp || '|' || nonce || '|' || target || '|' ||
        encode(pg_catalog.sha256(convert_to(payload::text,'UTF8')),'hex');
    PERFORM dg_financial_private.verify(a,sid,exp,sig,message);
    PERFORM pg_advisory_xact_lock(82472002);
    PERFORM dg_financial_private.verify(a,sid,exp,sig,message);

    IF NOT EXISTS (
        SELECT 1 FROM public.users u JOIN public.user_sessions s ON s.user_id=u.id
        JOIN public.account_identities i ON i.id=u.id
        JOIN public.account_memberships m ON m.account_id=u.id AND m.account_type=s.account_type
        WHERE u.id=a AND s.id=sid AND s.account_type='application_user'
          AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp()
          AND u.status='active' AND u.deleted_at IS NULL AND i.status='active'
          AND i.deleted_at IS NULL AND m.status='active'
    ) THEN RAISE EXCEPTION 'Staff session required' USING ERRCODE='42501'; END IF;

    SELECT COALESCE(bool_or(r.role_code='root_admin'), false), COALESCE(bool_or(r.role_code='admin'), false)
    INTO is_root, is_admin FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id
    WHERE ur.user_id=a AND ur.account_type='application_user' AND r.status='active'
      AND (ur.expires_at IS NULL OR ur.expires_at>clock_timestamp());
    IF NOT (is_root OR is_admin) THEN RAISE EXCEPTION 'Administrator required' USING ERRCODE='42501'; END IF;

    IF EXISTS (
        SELECT 1 FROM unnest(ARRAY['role.view','permission.view','permission.manage']) AS required(code)
        WHERE NOT EXISTS (
            SELECT 1 FROM public.permissions p WHERE p.permission_code=required.code
            AND (EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id
                         JOIN public.role_permissions rp ON rp.role_id=r.id
                         WHERE ur.user_id=a AND ur.account_type='application_user' AND r.status='active'
                           AND rp.permission_id=p.id AND (ur.expires_at IS NULL OR ur.expires_at>clock_timestamp()))
                 OR EXISTS(SELECT 1 FROM public.user_permission_overrides o WHERE o.user_id=a
                           AND o.account_type='application_user' AND o.permission_id=p.id AND lower(o.effect)='allow'
                           AND (o.expires_at IS NULL OR o.expires_at>clock_timestamp())))
            AND NOT EXISTS(SELECT 1 FROM public.user_permission_overrides o WHERE o.user_id=a
                           AND o.account_type='application_user' AND o.permission_id=p.id AND lower(o.effect)='deny'
                           AND (o.expires_at IS NULL OR o.expires_at>clock_timestamp()))
        )
    ) THEN RAISE EXCEPTION 'Permission management denied' USING ERRCODE='42501'; END IF;

    SELECT role_code INTO target_code FROM public.roles WHERE id=target FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Role not found' USING ERRCODE='P0002'; END IF;
    IF target_code='root_admin' OR (NOT is_root AND (
        target_code='admin' OR EXISTS(
            SELECT 1 FROM public.user_roles assigned
            JOIN public.user_roles elevated ON elevated.user_id=assigned.user_id
            JOIN public.roles r ON r.id=elevated.role_id
            WHERE assigned.role_id=target AND r.role_code IN ('root_admin','admin')
        )
    )) THEN RAISE EXCEPTION 'Protected role' USING ERRCODE='42501'; END IF;

    INSERT INTO public.dg_iam_management_nonces VALUES(a,nonce,to_timestamp(exp)) ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN RAISE EXCEPTION 'Replay rejected' USING ERRCODE='42501'; END IF;

    SELECT COALESCE(array_agg(permission_id ORDER BY permission_id), ARRAY[]::uuid[])
    INTO current_ids FROM public.role_permissions WHERE role_id=target;
    IF current_ids IS DISTINCT FROM expected_ids THEN RAISE EXCEPTION 'Stale permission selection' USING ERRCODE='55000'; END IF;
    IF EXISTS (SELECT 1 FROM unnest(desired_ids) AS requested(id) WHERE NOT EXISTS(SELECT 1 FROM public.permissions p WHERE p.id=requested.id)) THEN
        RAISE EXCEPTION 'Unknown permission' USING ERRCODE='22023';
    END IF;
    IF current_ids=desired_ids THEN RETURN target; END IF;

    DELETE FROM public.role_permissions WHERE role_id=target AND NOT(permission_id=ANY(desired_ids));
    INSERT INTO public.role_permissions(role_id,permission_id)
    SELECT target,id FROM unnest(desired_ids) AS desired(id) ON CONFLICT DO NOTHING;
    PERFORM 1 FROM public.users WHERE id IN (SELECT user_id FROM public.user_roles WHERE role_id=target) ORDER BY id FOR UPDATE;
    UPDATE public.user_sessions SET revoked_at=clock_timestamp(),revocation_reason='administrative'
      WHERE revoked_at IS NULL AND user_id IN (SELECT user_id FROM public.user_roles WHERE role_id=target);
    INSERT INTO public.audit_logs(actor_user_id,action,entity_type,entity_id,old_values,new_values)
      VALUES(a,'iam.role.permissions.replace','role',target,jsonb_build_object('permission_ids',current_ids),
        jsonb_build_object('permission_ids',desired_ids,'nonce',nonce));
    RETURN target;
END $$;

GRANT CREATE ON SCHEMA public TO dgcharge_iam_owner;
ALTER FUNCTION public.dg_role_permissions_replace_signed(uuid,uuid,bigint,text,uuid,uuid,jsonb) OWNER TO dgcharge_iam_owner;
REVOKE CREATE ON SCHEMA public FROM dgcharge_iam_owner;
REVOKE ALL ON FUNCTION public.dg_role_permissions_replace_signed(uuid,uuid,bigint,text,uuid,uuid,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dg_role_permissions_replace_signed(uuid,uuid,bigint,text,uuid,uuid,jsonb) TO dgcharge_app;

-- Grant the existing administrative catalog capabilities to the admin role so
-- the delegated matrix is available. Other application permissions stay intact.
INSERT INTO public.role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM public.roles r CROSS JOIN public.permissions p
WHERE r.role_code='admin' AND p.permission_code IN ('role.view','permission.view','permission.manage')
ON CONFLICT DO NOTHING;

COMMIT;
