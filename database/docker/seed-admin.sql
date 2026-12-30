\getenv password_hash_b64 DGCHARGE_ADMIN_HASH_B64
\getenv admin_email DGCHARGE_ADMIN_EMAIL

BEGIN;

SELECT NOT EXISTS (
    SELECT FROM public.users WHERE lower(email) = lower(:'admin_email')
) AS add_local_admin \gset

\if :add_local_admin
SELECT id AS admin_role_id
FROM public.roles
WHERE role_code = 'root_admin' AND status = 'active' \gset

INSERT INTO public.users (email, password_hash, status)
VALUES (lower(:'admin_email'), convert_from(decode(:'password_hash_b64', 'base64'), 'UTF8'), 'active')
RETURNING id AS admin_id \gset

SELECT public.dg_v3_attach_iam(:'admin_id', 'application_user');

INSERT INTO public.user_profiles (user_id, full_name, account_type)
VALUES (:'admin_id', 'Local Administrator', 'application_user');

INSERT INTO public.user_roles (user_id, role_id, assigned_at, account_type)
VALUES (:'admin_id', :'admin_role_id', now(), 'application_user');
\endif

COMMIT;
