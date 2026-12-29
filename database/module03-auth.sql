BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS dg_auth_refresh_hash ON public.user_sessions(refresh_token_hash);
GRANT INSERT ON public.user_sessions,public.login_history TO dgcharge_app;
GRANT UPDATE (revoked_at,last_used_at) ON public.user_sessions TO dgcharge_app;
GRANT UPDATE (last_login_at) ON public.users TO dgcharge_app;
COMMIT;
