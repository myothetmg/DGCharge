-- Disposable PostgreSQL integration check. All fixture records roll back.
BEGIN;
INSERT INTO dg_financial_private.signing_key(singleton,secret) VALUES(true,decode(repeat('ab',32),'hex'));
INSERT INTO public.users(id,username,email,password_hash,status,email_verified_at,station_scope)
VALUES('99999999-0000-4000-8000-000000000061','ops-check','ops-check@dgcharge.example','test-hash','active',now(),'none');
SELECT public.dg_v3_attach_iam('99999999-0000-4000-8000-000000000061','application_user');
INSERT INTO public.user_roles(user_id,role_id,account_type)
SELECT '99999999-0000-4000-8000-000000000061',id,'application_user' FROM public.roles WHERE role_code='operator';
INSERT INTO public.user_permission_overrides(user_id,permission_id,effect,reason,account_type)
SELECT '99999999-0000-4000-8000-000000000061',id,'allow','Local test','application_user'
FROM public.permissions WHERE permission_code IN ('wallet.create','cash.report','cash.verify');
INSERT INTO public.stations(id,station_code,station_name,ownership_type,status,location,address_line,city,region) VALUES
('99999999-0000-4000-8000-000000000062','OPS-CHECK-1','Assigned station','dg_owned','active',extensions.ST_SetSRID(extensions.ST_MakePoint(96,16),4326)::extensions.geography,'Test address','Yangon','Yangon'),
('99999999-0000-4000-8000-000000000063','OPS-CHECK-2','Unassigned station','dg_owned','active',extensions.ST_SetSRID(extensions.ST_MakePoint(96,16),4326)::extensions.geography,'Test address','Yangon','Yangon');
SET LOCAL ROLE dgcharge_iam_owner;
UPDATE public.users SET station_scope='selected' WHERE id='99999999-0000-4000-8000-000000000061';
INSERT INTO public.user_station_assignments(user_id,station_id,assigned_at)
VALUES('99999999-0000-4000-8000-000000000061','99999999-0000-4000-8000-000000000062',now());
RESET ROLE;
GRANT dgcharge_auth_login TO postgres;
SET LOCAL ROLE dgcharge_auth_login;
SELECT public.dg_auth_issue_mode('99999999-0000-4000-8000-000000000061','test-hash',repeat('6',64),'staff') AS ops_sid \gset
RESET ROLE;
SELECT set_config('demo.verify.ops_sid', :'ops_sid', true);
SELECT set_config('demo.verify.ops_exp', (extract(epoch FROM clock_timestamp())::bigint+30)::text, true);
SELECT set_config('demo.verify.ops_sig', encode(extensions.hmac(convert_to('operational wallet check','UTF8'),decode(repeat('ab',32),'hex'),'sha256'),'hex'),true);
SET LOCAL ROLE dgcharge_wallet_owner;
SELECT public.dg_wallet_authorize('99999999-0000-4000-8000-000000000061',current_setting('demo.verify.ops_sid')::uuid,current_setting('demo.verify.ops_exp')::bigint,current_setting('demo.verify.ops_sig'),'operational wallet check','wallet.create');
RESET ROLE;
SET LOCAL ROLE dgcharge_payment_owner;
DO $$ BEGIN
 IF NOT public.dg_cash_actor('99999999-0000-4000-8000-000000000061','site_attendant','cash.report','99999999-0000-4000-8000-000000000062') OR
 NOT public.dg_cash_actor('99999999-0000-4000-8000-000000000061','finance_operator','cash.verify','99999999-0000-4000-8000-000000000062') OR
 public.dg_cash_actor('99999999-0000-4000-8000-000000000061','finance_operator','cash.verify','99999999-0000-4000-8000-000000000063') THEN RAISE EXCEPTION 'Cash scope or permission check failed'; END IF;
END $$;
RESET ROLE;
UPDATE public.user_permission_overrides o SET effect='deny' FROM public.permissions p WHERE o.permission_id=p.id AND p.permission_code IN ('wallet.create','cash.verify') AND o.user_id='99999999-0000-4000-8000-000000000061';
SET LOCAL ROLE dgcharge_wallet_owner;
DO $$ BEGIN
 BEGIN
  PERFORM public.dg_wallet_authorize('99999999-0000-4000-8000-000000000061',current_setting('demo.verify.ops_sid')::uuid,current_setting('demo.verify.ops_exp')::bigint,current_setting('demo.verify.ops_sig'),'operational wallet check','wallet.create');
  RAISE EXCEPTION 'Wallet deny override ignored';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SET LOCAL ROLE dgcharge_payment_owner;
DO $$ BEGIN
 IF public.dg_cash_actor('99999999-0000-4000-8000-000000000061','finance_operator','cash.verify','99999999-0000-4000-8000-000000000062') THEN RAISE EXCEPTION 'Cash deny override ignored'; END IF;
END $$;
RESET ROLE;
SELECT 'Operational database checks: wallet permission, cash permissions, station scope and deny overrides passed';
ROLLBACK;
