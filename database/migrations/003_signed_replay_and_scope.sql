BEGIN;

CREATE OR REPLACE FUNCTION public.dg_iam_change_signed(a uuid, sid uuid, exp bigint, sig text, target uuid, op text, code text, reason text) RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    SET "dgcharge.import_batch" TO ''
    AS $$
DECLARE perm text; old_status text; next_status text; rid uuid; pid uuid; n bigint;
BEGIN
 IF target IS NULL OR op IS NULL OR code IS NULL OR reason IS NULL OR length(reason)>1000 OR length(trim(reason))=0 OR length(code)>100 OR position('|' in code)>0 OR position('|' in op)>0 THEN RAISE EXCEPTION 'Invalid request' USING ERRCODE='22023'; END IF;
 PERFORM dg_financial_private.verify(a,sid,exp,sig,'iam.change|'||a||'|'||sid||'|'||exp||'|'||target||'|'||op||'|'||code||'|'||reason);
 PERFORM pg_advisory_xact_lock(82472002);
 perm:=CASE WHEN op IN ('activate','deactivate','suspend','reactivate') THEN 'user.'||op WHEN op IN ('assign','unassign') THEN 'user.assign_role' WHEN op IN ('allow','deny','clear') THEN 'permission.manage' END;
 IF perm IS NULL OR a=target OR NOT EXISTS(SELECT 1 FROM public.users WHERE id=a AND status='active' AND deleted_at IS NULL) OR NOT EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id WHERE ur.user_id=a AND r.role_code='root_admin' AND r.status='active' AND (ur.expires_at IS NULL OR ur.expires_at>clock_timestamp())) THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.permissions p WHERE p.permission_code=perm AND (EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id JOIN public.role_permissions rp ON rp.role_id=r.id WHERE ur.user_id=a AND r.status='active' AND rp.permission_id=p.id AND (ur.expires_at IS NULL OR ur.expires_at>clock_timestamp())) OR EXISTS(SELECT 1 FROM public.user_permission_overrides o WHERE o.user_id=a AND o.permission_id=p.id AND o.effect='allow' AND (o.expires_at IS NULL OR o.expires_at>clock_timestamp()))) AND NOT EXISTS(SELECT 1 FROM public.user_permission_overrides o WHERE o.user_id=a AND o.permission_id=p.id AND o.effect='deny' AND (o.expires_at IS NULL OR o.expires_at>clock_timestamp()))) THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM dg_financial_private.verify(a,sid,exp,sig,'iam.change|'||a||'|'||sid||'|'||exp||'|'||target||'|'||op||'|'||code||'|'||reason);
 -- These legacy signatures contain no explicit nonce. Reserve a one-use identifier
 -- derived from the validated proof for the duration of its validity.
 INSERT INTO public.dg_iam_management_nonces(actor_id,nonce,expires_at)
 VALUES(a,substr(encode(public.digest(sig,'sha256'),'hex'),1,32)::uuid,to_timestamp(exp))
 ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RAISE EXCEPTION 'Replay rejected' USING ERRCODE='42501'; END IF;

 SELECT status INTO old_status FROM public.users WHERE id=target AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND OR EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id WHERE ur.user_id=target AND r.role_code='root_admin') THEN RAISE EXCEPTION 'Protected or missing target' USING ERRCODE='42501'; END IF;
 IF op IN ('activate','deactivate','suspend','reactivate') THEN
 IF code<>'' OR NOT coalesce((op='activate' AND old_status='inactive') OR (op='reactivate' AND old_status='suspended') OR (op IN ('deactivate','suspend') AND old_status='active'),false) THEN RAISE EXCEPTION 'Invalid transition' USING ERRCODE='22023'; END IF;
 next_status:=CASE op WHEN 'deactivate' THEN 'inactive' WHEN 'suspend' THEN 'suspended' ELSE 'active' END;
 UPDATE public.users SET status=next_status,updated_at=clock_timestamp() WHERE id=target;
 INSERT INTO public.user_status_history(user_id,old_status,new_status,reason,changed_by,changed_at) VALUES(target,old_status,next_status,reason,a,clock_timestamp()); n:=1;
 ELSIF op IN ('assign','unassign') THEN
 SELECT id INTO rid FROM public.roles WHERE role_code=code AND role_code<>'root_admin' AND (op='unassign' OR status='active');
 IF NOT FOUND THEN RAISE EXCEPTION 'Invalid role' USING ERRCODE='42501'; END IF;
 IF op='assign' THEN INSERT INTO public.user_roles(user_id,role_id,assigned_by,assigned_at) SELECT target,rid,a,clock_timestamp() WHERE NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=target AND role_id=rid AND (expires_at IS NULL OR expires_at>clock_timestamp()));
 ELSE DELETE FROM public.user_roles WHERE user_id=target AND role_id=rid; END IF;
 GET DIAGNOSTICS n=ROW_COUNT;
 ELSE
 SELECT id INTO pid FROM public.permissions WHERE permission_code=code;
 IF NOT FOUND THEN RAISE EXCEPTION 'Invalid permission' USING ERRCODE='22023'; END IF;
 DELETE FROM public.user_permission_overrides WHERE user_id=target AND permission_id=pid;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF op<>'clear' THEN INSERT INTO public.user_permission_overrides(user_id,permission_id,effect,reason,created_by) VALUES(target,pid,op,reason,a); n:=1; END IF;
 END IF;
 UPDATE public.user_sessions SET revoked_at=clock_timestamp(),revocation_reason='administrative' WHERE user_id=target AND revoked_at IS NULL;
 INSERT INTO public.audit_logs(actor_user_id,action,entity_type,entity_id,new_values) VALUES(a,'iam.change.'||op,'user',target,jsonb_build_object('code',code,'reason',reason,'affected',n,'status',next_status));
 RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.dg_iam_revoke_sessions_signed(a uuid, sid uuid, exp bigint, sig text, target uuid) RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    SET "dgcharge.import_batch" TO ''
    AS $$
DECLARE n bigint;
BEGIN
 PERFORM dg_financial_private.verify(a,sid,exp,sig,'iam.sessions.revoke|'||a||'|'||sid||'|'||exp||'|'||target);

 IF a IS NULL OR sid IS NULL OR target IS NULL
    OR exp IS NULL OR sig IS NULL
 THEN
    RAISE EXCEPTION 'Invalid request'
        USING ERRCODE='22023';
 END IF;

 -- Serialize administrative IAM operations.
 PERFORM pg_advisory_xact_lock(82472002);

 -- Lock actor and target in deterministic UUID order.
 -- Refresh and logout also lock the user row.
 PERFORM u.id
 FROM public.users u
 WHERE u.id IN(a,target)
   AND u.deleted_at IS NULL
 ORDER BY u.id
 FOR UPDATE;

 IF NOT EXISTS(
     SELECT 1
     FROM public.users
     WHERE id=target
       AND deleted_at IS NULL
 ) THEN
     RAISE EXCEPTION 'Protected or missing target'
         USING ERRCODE='42501';
 END IF;

 -- Revalidate actor session after lock acquisition.
 PERFORM dg_financial_private.verify(
     a,sid,exp,sig,
     'iam.sessions.revoke|'||a||'|'||sid||'|'||exp||'|'||target
 );
 -- These legacy signatures contain no explicit nonce. Reserve a one-use identifier
 -- derived from the validated proof for the duration of its validity.
 INSERT INTO public.dg_iam_management_nonces(actor_id,nonce,expires_at)
 VALUES(a,substr(encode(public.digest(sig,'sha256'),'hex'),1,32)::uuid,to_timestamp(exp))
 ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RAISE EXCEPTION 'Replay rejected' USING ERRCODE='42501'; END IF;


 IF NOT EXISTS(SELECT 1 FROM public.users WHERE id=a AND status='active' AND deleted_at IS NULL) THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF a<>target THEN
 IF NOT EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id WHERE ur.user_id=a AND r.role_code='root_admin' AND r.status='active' AND (ur.expires_at IS NULL OR ur.expires_at>clock_timestamp())) OR NOT EXISTS(SELECT 1 FROM public.permissions p WHERE p.permission_code='user.sessions_manage' AND (EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id JOIN public.role_permissions rp ON rp.role_id=r.id WHERE ur.user_id=a AND r.status='active' AND rp.permission_id=p.id AND (ur.expires_at IS NULL OR ur.expires_at>clock_timestamp())) OR EXISTS(SELECT 1 FROM public.user_permission_overrides o WHERE o.user_id=a AND o.permission_id=p.id AND lower(o.effect)='allow' AND (o.expires_at IS NULL OR o.expires_at>clock_timestamp()))) AND NOT EXISTS(SELECT 1 FROM public.user_permission_overrides o WHERE o.user_id=a AND o.permission_id=p.id AND lower(o.effect)='deny' AND (o.expires_at IS NULL OR o.expires_at>clock_timestamp()))) OR EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id WHERE ur.user_id=target AND r.role_code='root_admin') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 END IF;
 UPDATE public.user_sessions SET revoked_at=clock_timestamp(),revocation_reason='administrative' WHERE user_id=target AND revoked_at IS NULL;
 GET DIAGNOSTICS n=ROW_COUNT;
 INSERT INTO public.audit_logs(actor_user_id,action,entity_type,entity_id,new_values) VALUES(a,'iam.sessions.revoke','user',target,jsonb_build_object('revoked_count',n));
 RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.dg_cash_report(p_actor uuid, p_wallet uuid, p_station uuid, p_operator uuid, p_amount bigint, p_key text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    SET "dgcharge.import_batch" TO ''
    AS $_$
DECLARE c public.dg_cash_topups%ROWTYPE; payer uuid; method uuid; cid uuid:=gen_random_uuid(); pid uuid:=gen_random_uuid();
BEGIN
 IF p_actor IS NULL OR p_wallet IS NULL OR p_station IS NULL OR p_operator IS NULL OR p_amount IS NULL OR p_amount<=0 OR p_key IS NULL OR p_key !~ '^[A-Za-z0-9:_-]{16,100}$' THEN RAISE EXCEPTION 'Invalid cash request' USING ERRCODE='22023'; END IF;
 IF p_actor=p_operator OR NOT public.dg_cash_actor(p_actor,'site_attendant','cash.report',p_station) OR NOT EXISTS(SELECT 1 FROM public.stations WHERE id=p_station AND status='active' AND deleted_at IS NULL) THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 IF NOT public.dg_cash_actor(p_operator,'finance_operator','cash.verify',p_station) THEN RAISE EXCEPTION 'Operator not assigned' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_key,7407));
 SELECT * INTO c FROM public.dg_cash_topups WHERE idempotency_key=p_key;
 IF FOUND THEN IF (c.collector_id,c.wallet_id,c.station_id,c.operator_id,c.amount) IS DISTINCT FROM (p_actor,p_wallet,p_station,p_operator,p_amount) THEN RAISE EXCEPTION 'Key reused' USING ERRCODE='23505'; END IF; RETURN public.dg_cash_result(c); END IF;

 SELECT d.user_id INTO payer FROM public.wallets w JOIN public.wallet_accounts a ON a.wallet_id=w.id AND a.account_code='MAIN' JOIN public.drivers d ON d.id=w.owner_driver_id JOIN public.users u ON u.id=d.user_id WHERE w.id=p_wallet AND w.wallet_type='personal' AND w.status='active' AND a.status='active' AND d.driver_status='active' AND u.status='active' AND u.deleted_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Wallet not found' USING ERRCODE='P0002'; END IF;
 SELECT id INTO method FROM public.payment_methods WHERE method_code='cash' AND is_enabled AND supported_for_topup;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cash disabled' USING ERRCODE='55000'; END IF;
 INSERT INTO public.payments(id,payment_reference,payment_type,payer_user_id,amount,currency_code,payment_method_id,status,idempotency_key) VALUES(pid,'C-'||pid,'topup',payer,p_amount,'MMK',method,'pending','cash:'||cid);
 INSERT INTO public.dg_cash_topups(id,wallet_id,station_id,operator_id,collector_id,amount,idempotency_key,payment_id) VALUES(cid,p_wallet,p_station,p_operator,p_actor,p_amount,p_key,pid) RETURNING * INTO c;
 INSERT INTO public.payment_status_history(payment_id,new_status,changed_by,reason) VALUES(pid,'pending',p_actor,'Cash reported');
 INSERT INTO public.audit_logs(actor_user_id,action,entity_type,entity_id,new_values) VALUES(p_actor,'cash.report','dg_cash_topups',cid,jsonb_build_object('amount',p_amount::text,'payment_id',pid));
 RETURN public.dg_cash_result(c);
END $_$;

COMMIT;