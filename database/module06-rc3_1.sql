BEGIN;
CREATE TABLE public.driver_auth_limits(rate_key text PRIMARY KEY, attempts integer NOT NULL CHECK(attempts>0), expires_at timestamptz NOT NULL);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.driver_auth_limits TO dgcharge_app;
GRANT SELECT,INSERT ON public.otp_verifications TO dgcharge_app;
GRANT UPDATE(expires_at,attempt_count,verified_at,user_id) ON public.otp_verifications TO dgcharge_app;
GRANT UPDATE(password_hash,phone_verified_at,status,updated_at,last_login_at) ON public.users TO dgcharge_app;
GRANT UPDATE(driver_status,updated_at) ON public.drivers TO dgcharge_app;
COMMIT;
