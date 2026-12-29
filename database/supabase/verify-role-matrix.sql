-- Run only in a disposable DB with a migrated empty fixture. All test rows roll back.
BEGIN;
INSERT INTO dg_financial_private.signing_key(singleton,secret) VALUES(true,decode(repeat('ab',32),'hex'));

INSERT INTO public.users(id,username,email,password_hash,status,email_verified_at) VALUES
 ('99999999-0000-4000-8000-000000000011','matrix-root','matrix-root@dgcharge.example','test-hash','active',now()),
 ('99999999-0000-4000-8000-000000000012','matrix-admin','matrix-admin@dgcharge.example','test-hash','active',now()),
 ('99999999-0000-4000-8000-000000000013','matrix-operator','matrix-operator@dgcharge.example','test-hash','active',now());
SELECT public.dg_v3_attach_iam(id,'application_user') FROM public.users WHERE username LIKE 'matrix-%';
INSERT INTO public.user_roles(user_id,role_id,account_type) SELECT u.id,r.id,'application_user' FROM public.users u JOIN public.roles r ON
 r.role_code=CASE u.username WHEN 'matrix-root' THEN 'root_admin' WHEN 'matrix-admin' THEN 'admin' WHEN 'matrix-operator' THEN 'operator' END
 WHERE u.username LIKE 'matrix-%';
GRANT dgcharge_auth_login TO postgres;
SET LOCAL ROLE dgcharge_auth_login;
SELECT public.dg_auth_issue_mode('99999999-0000-4000-8000-000000000011','test-hash',repeat('1',64),'staff') AS root_sid \gset
SELECT public.dg_auth_issue_mode('99999999-0000-4000-8000-000000000012','test-hash',repeat('2',64),'staff') AS admin_sid \gset
SELECT public.dg_auth_issue_mode('99999999-0000-4000-8000-000000000013','test-hash',repeat('3',64),'staff') AS operator_sid \gset
RESET ROLE;

CREATE FUNCTION pg_temp.matrix_call(actor uuid, sid uuid, target uuid, expected uuid[], desired uuid[]) RETURNS uuid
LANGUAGE plpgsql AS $$
DECLARE expiry bigint:=extract(epoch from clock_timestamp())::bigint+30;
        nonce uuid:=gen_random_uuid(); payload jsonb; message text; proof text;
BEGIN
    payload:=jsonb_build_object('expected_ids',expected,'permission_ids',desired);
    message:='iam.role.permissions.replace|'||actor||'|'||sid||'|'||expiry||'|'||nonce||'|'||target||'|'||encode(sha256(convert_to(payload::text,'UTF8')),'hex');
    proof:=encode(extensions.hmac(convert_to(message,'UTF8'),decode(repeat('ab',32),'hex'),'sha256'),'hex');
    RETURN public.dg_role_permissions_replace_signed(actor,sid,expiry,proof,nonce,target,payload);
END $$;

SELECT set_config('demo.verify.root_sid', :'root_sid', true);
SELECT set_config('demo.verify.admin_sid', :'admin_sid', true);
SELECT set_config('demo.verify.operator_sid', :'operator_sid', true);

DO $$
DECLARE root_id uuid:='99999999-0000-4000-8000-000000000011';
        admin_id uuid:='99999999-0000-4000-8000-000000000012';
        operator_id uuid:='99999999-0000-4000-8000-000000000013';
        root_sid uuid:=current_setting('demo.verify.root_sid')::uuid;
        admin_sid uuid:=current_setting('demo.verify.admin_sid')::uuid;
        operator_sid uuid:=current_setting('demo.verify.operator_sid')::uuid;
        root_role uuid; admin_role uuid; operator_role uuid; finance_role uuid;
        former uuid[]; desired uuid[];
BEGIN
    SELECT id INTO root_role FROM public.roles WHERE role_code='root_admin';
    SELECT id INTO admin_role FROM public.roles WHERE role_code='admin';
    SELECT id INTO operator_role FROM public.roles WHERE role_code='operator';
    SELECT id INTO finance_role FROM public.roles WHERE role_code='finance_operator';
    SELECT COALESCE(array_agg(permission_id ORDER BY permission_id),ARRAY[]::uuid[]) INTO former FROM public.role_permissions WHERE role_id=operator_role;
    desired:=CASE WHEN cardinality(former)>0 THEN ARRAY[]::uuid[] ELSE ARRAY[(SELECT id FROM public.permissions LIMIT 1)] END;
    PERFORM pg_temp.matrix_call(root_id,root_sid,operator_role,former,desired);
    IF NOT EXISTS(SELECT 1 FROM public.user_sessions WHERE id=operator_sid AND revoked_at IS NOT NULL) THEN RAISE EXCEPTION 'Affected session was not revoked'; END IF;
    BEGIN
        PERFORM pg_temp.matrix_call(root_id,root_sid,operator_role,former,desired);
        RAISE EXCEPTION 'Stale selection accepted';
    EXCEPTION WHEN SQLSTATE '55000' THEN NULL; END;
    SELECT COALESCE(array_agg(permission_id ORDER BY permission_id),ARRAY[]::uuid[]) INTO former FROM public.role_permissions WHERE role_id=finance_role;
    desired:=CASE WHEN cardinality(former)>0 THEN ARRAY[]::uuid[] ELSE ARRAY[(SELECT id FROM public.permissions LIMIT 1)] END;
    PERFORM pg_temp.matrix_call(admin_id,admin_sid,finance_role,former,desired);
    IF (SELECT count(*) FROM public.role_permissions WHERE role_id=finance_role)<>cardinality(desired) THEN RAISE EXCEPTION 'Admin save failed'; END IF;
    BEGIN
        PERFORM pg_temp.matrix_call(admin_id,admin_sid,admin_role,ARRAY[]::uuid[],ARRAY[]::uuid[]);
        RAISE EXCEPTION 'Admin could edit own privileged role';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    BEGIN
        PERFORM pg_temp.matrix_call(root_id,root_sid,root_role,ARRAY[]::uuid[],ARRAY[]::uuid[]);
        RAISE EXCEPTION 'Root role protection failed';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    BEGIN
        PERFORM pg_temp.matrix_call(operator_id,operator_sid,finance_role,ARRAY[]::uuid[],ARRAY[]::uuid[]);
        RAISE EXCEPTION 'Non-admin accepted';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    IF NOT has_function_privilege('dgcharge_app','public.dg_role_permissions_replace_signed(uuid,uuid,bigint,text,uuid,uuid,jsonb)','EXECUTE')
       OR has_function_privilege('dgcharge_auth_login','public.dg_role_permissions_replace_signed(uuid,uuid,bigint,text,uuid,uuid,jsonb)','EXECUTE') THEN
        RAISE EXCEPTION 'Role matrix function grants invalid';
    END IF;
    IF (SELECT count(*) FROM public.audit_logs WHERE action='iam.role.permissions.replace') <> 2 THEN RAISE EXCEPTION 'Permission audit history missing'; END IF;
END $$;
SELECT 'Role matrix integration: root and admin saves, stale conflict, protected roles, audit, session revocation passed';
ROLLBACK;
