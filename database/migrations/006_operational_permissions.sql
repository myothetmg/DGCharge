BEGIN;

-- Wallet commands still require an active signed application-user session and
-- the specific wallet permission. Scope is determined by the account type.
GRANT SELECT(account_type) ON public.user_sessions TO dgcharge_wallet_owner;
GRANT SELECT(account_id,account_type,status) ON public.account_memberships TO dgcharge_wallet_owner, dgcharge_payment_owner;
GRANT SELECT(id,status,deleted_at) ON public.account_identities TO dgcharge_wallet_owner, dgcharge_payment_owner;

CREATE OR REPLACE FUNCTION public.dg_wallet_authorize(a uuid, sid uuid, exp bigint, sig text, msg text, perm text) RETURNS void
LANGUAGE plpgsql SET search_path TO 'pg_catalog', 'pg_temp'
AS $$
BEGIN
 PERFORM dg_financial_private.verify(a,sid,exp,sig,msg);
 IF NOT EXISTS (
   SELECT 1 FROM public.users u JOIN public.user_sessions s ON s.user_id=u.id
   JOIN public.account_memberships m ON m.account_id=u.id AND m.account_type=s.account_type
   JOIN public.account_identities i ON i.id=u.id
   WHERE u.id=a AND s.id=sid AND s.account_type='application_user'
     AND u.status='active' AND u.deleted_at IS NULL AND m.status='active'
     AND i.status='active' AND i.deleted_at IS NULL
 ) OR NOT EXISTS (
   SELECT 1 FROM public.permissions p WHERE p.permission_code=perm
   AND (EXISTS (SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id
       JOIN public.role_permissions rp ON rp.role_id=r.id
       WHERE ur.user_id=a AND ur.account_type='application_user' AND r.status='active'
       AND rp.permission_id=p.id AND (ur.expires_at IS NULL OR ur.expires_at>clock_timestamp()))
     OR EXISTS (SELECT 1 FROM public.user_permission_overrides o WHERE o.user_id=a
       AND o.account_type='application_user' AND o.permission_id=p.id AND lower(o.effect)='allow'
       AND (o.expires_at IS NULL OR o.expires_at>clock_timestamp())))
   AND NOT EXISTS (SELECT 1 FROM public.user_permission_overrides o WHERE o.user_id=a
       AND o.account_type='application_user' AND o.permission_id=p.id AND lower(o.effect)='deny'
       AND (o.expires_at IS NULL OR o.expires_at>clock_timestamp()))
 ) THEN RAISE EXCEPTION 'Wallet access denied' USING ERRCODE='42501'; END IF;
END $$;

-- Keep the legacy signature for existing signed cash callers. p_role no longer
-- determines eligibility; effective permissions and station assignments do.
CREATE OR REPLACE FUNCTION public.dg_cash_actor(p_actor uuid, p_role text, p_perm text, p_station uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path TO 'pg_catalog', 'pg_temp'
AS $$
 SELECT EXISTS (
   SELECT 1 FROM public.users u
   JOIN public.account_memberships m ON m.account_id=u.id AND m.account_type='application_user'
   JOIN public.account_identities i ON i.id=u.id
   WHERE u.id=p_actor AND u.status='active' AND u.deleted_at IS NULL
     AND m.status='active' AND i.status='active' AND i.deleted_at IS NULL
     AND EXISTS (SELECT 1 FROM public.stations s WHERE s.id=p_station AND s.deleted_at IS NULL)
     AND ((u.station_scope='selected' AND EXISTS (SELECT 1 FROM public.user_station_assignments x
           WHERE x.user_id=u.id AND x.station_id=p_station AND x.revoked_at IS NULL))
       OR (u.station_scope='all' AND NOT EXISTS (SELECT 1 FROM public.user_roles ar
           JOIN public.roles rr ON rr.id=ar.role_id WHERE ar.user_id=u.id
           AND ar.account_type='application_user' AND rr.role_code='site_attendant'
           AND rr.status='active' AND (ar.expires_at IS NULL OR ar.expires_at>now()))))
 ) AND EXISTS (
   SELECT 1 FROM public.permissions p WHERE p.permission_code=p_perm
   AND (EXISTS (SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id
         JOIN public.role_permissions rp ON rp.role_id=r.id WHERE ur.user_id=p_actor
         AND ur.account_type='application_user' AND r.status='active' AND rp.permission_id=p.id
         AND (ur.expires_at IS NULL OR ur.expires_at>now()))
       OR EXISTS (SELECT 1 FROM public.user_permission_overrides o WHERE o.user_id=p_actor
         AND o.account_type='application_user' AND o.permission_id=p.id AND lower(o.effect)='allow'
         AND (o.expires_at IS NULL OR o.expires_at>now())))
   AND NOT EXISTS (SELECT 1 FROM public.user_permission_overrides o WHERE o.user_id=p_actor
         AND o.account_type='application_user' AND o.permission_id=p.id AND lower(o.effect)='deny'
         AND (o.expires_at IS NULL OR o.expires_at>now()))
 );
$$;

COMMIT;
