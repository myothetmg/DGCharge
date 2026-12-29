BEGIN;
SET LOCAL search_path=pg_catalog,public;
ALTER TABLE public.users ADD COLUMN station_scope text NOT NULL DEFAULT 'selected'
 CHECK(station_scope IN ('none','selected','all'));
UPDATE public.users u SET station_scope='none' WHERE NOT EXISTS(SELECT FROM public.user_station_assignments s WHERE s.user_id=u.id AND s.revoked_at IS NULL);
ALTER TABLE public.users ALTER COLUMN station_scope SET DEFAULT 'none';
CREATE UNIQUE INDEX dg_username_normal ON public.users(lower(trim(username))) WHERE username IS NOT NULL;
-- Match the local, international and +95 forms accepted by driver authentication.
CREATE UNIQUE INDEX dg_phone_normal ON public.users
 ((regexp_replace(regexp_replace(phone,'[ -]','','g'),'^([+]?95|0)','95')))
 WHERE phone IS NOT NULL;
CREATE UNIQUE INDEX dg_email_normal ON public.users(lower(trim(email))) WHERE email IS NOT NULL;
-- The application already has table-level writes. Restrict new scope changes to signed routines.
CREATE FUNCTION public.dg_guard_scope() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF current_user <> 'dgcharge_iam_owner' AND
 ((TG_OP='INSERT' AND NEW.station_scope<>'none') OR (TG_OP='UPDATE' AND NEW.station_scope IS DISTINCT FROM OLD.station_scope))
 THEN RAISE EXCEPTION 'Signed scope required' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.dg_guard_scope() FROM PUBLIC;
CREATE TRIGGER dg_scope_write BEFORE INSERT OR UPDATE OF station_scope ON public.users FOR EACH ROW EXECUTE FUNCTION public.dg_guard_scope();
GRANT SELECT(username,station_scope,email_verified_at),UPDATE(username,email,phone,email_verified_at,station_scope) ON public.users TO dgcharge_iam_owner;
GRANT SELECT,INSERT,UPDATE(revoked_at) ON public.user_station_assignments TO dgcharge_iam_owner;
GRANT SELECT(id,deleted_at) ON public.stations TO dgcharge_iam_owner;


CREATE OR REPLACE FUNCTION public.dg_iam_manage_json_signed(a uuid, sid uuid, exp bigint, sig text, nonce uuid, op text, target uuid, payload jsonb) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    SET "dgcharge.import_batch" TO ''
    AS $_$
DECLARE perm text; msg text; code text; name text; reason text; effect text; pid uuid; rid uuid; item text;
BEGIN
 IF a IS NULL OR sid IS NULL OR exp IS NULL OR sig IS NULL OR nonce IS NULL OR target IS NULL OR op IS NULL OR payload IS NULL OR jsonb_typeof(payload)<>'object' OR octet_length(payload::text)>(CASE WHEN op='user.scope' THEN 1048576 ELSE 16384 END) THEN RAISE EXCEPTION 'Invalid request' USING ERRCODE='22023'; END IF;
 msg:='iam.manage.json|'||a||'|'||sid||'|'||exp||'|'||nonce||'|'||op||'|'||target||'|'||encode(public.digest(convert_to(payload::text,'UTF8'),'sha256'),'hex');
 PERFORM dg_financial_private.verify(a,sid,exp,sig,msg);
 PERFORM pg_advisory_xact_lock(82472002);
 PERFORM dg_financial_private.verify(a,sid,exp,sig,msg);
 perm:=CASE WHEN op IN ('role.create','role.update','role.delete') THEN 'role.manage' WHEN op IN ('role.grant','role.revoke','override.set','override.clear') THEN 'permission.manage' WHEN op IN ('user.update','user.identity') THEN 'user.update' WHEN op IN ('user.assign','user.scope','user.replace') THEN 'user.assign_role' END;
 IF perm IS NULL OR NOT EXISTS(SELECT 1 FROM public.users WHERE id=a AND status='active' AND deleted_at IS NULL) OR NOT EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id WHERE ur.user_id=a AND r.role_code='root_admin' AND r.status='active' AND (ur.expires_at IS NULL OR ur.expires_at>clock_timestamp())) THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.permissions p WHERE p.permission_code=perm AND (EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id JOIN public.role_permissions rp ON rp.role_id=r.id WHERE ur.user_id=a AND r.status='active' AND rp.permission_id=p.id AND (ur.expires_at IS NULL OR ur.expires_at>clock_timestamp())) OR EXISTS(SELECT 1 FROM public.user_permission_overrides o WHERE o.user_id=a AND o.permission_id=p.id AND lower(o.effect)='allow' AND (o.expires_at IS NULL OR o.expires_at>clock_timestamp()))) AND NOT EXISTS(SELECT 1 FROM public.user_permission_overrides o WHERE o.user_id=a AND o.permission_id=p.id AND lower(o.effect)='deny' AND (o.expires_at IS NULL OR o.expires_at>clock_timestamp()))) THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 INSERT INTO public.dg_iam_management_nonces VALUES(a,nonce,to_timestamp(exp)) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RAISE EXCEPTION 'Replay rejected' USING ERRCODE='42501'; END IF;
 IF op IN ('user.identity','user.scope','user.replace','user.update','user.assign','override.set','override.clear') THEN
 IF a=target OR EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id WHERE ur.user_id=target AND r.role_code='root_admin') THEN RAISE EXCEPTION 'Protected user' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.users WHERE id=target AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing user' USING ERRCODE='P0002'; END IF;

 IF op IN ('user.identity','user.scope','user.replace','override.clear') AND coalesce(length(trim(payload->>'reason')),0) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Reason required' USING ERRCODE='22023'; END IF;
 IF op IN ('user.identity','user.replace','user.assign') AND EXISTS(SELECT 1 FROM public.drivers WHERE user_id=target) THEN
   RAISE EXCEPTION 'Driver identity requires verified driver workflow' USING ERRCODE='42501';
 END IF;
 IF op='user.identity' THEN
   IF NOT (payload ?& ARRAY['username','email','phone']) OR coalesce(payload->>'email','') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
   OR (payload->>'username') !~ '^[a-z0-9_.-]{3,100}$' OR (payload->>'phone') !~ '^[+]?[0-9]{7,15}$'
   THEN RAISE EXCEPTION 'Invalid identity' USING ERRCODE='22023'; END IF;
   UPDATE public.users SET username=payload->>'username',email=lower(payload->>'email'),phone=payload->>'phone',
   email_verified_at=CASE WHEN email IS DISTINCT FROM lower(payload->>'email') THEN NULL ELSE email_verified_at END,
   phone_verified_at=CASE WHEN phone IS DISTINCT FROM (payload->>'phone') THEN NULL ELSE phone_verified_at END,updated_at=clock_timestamp() WHERE id=target;
 ELSIF op='user.scope' THEN
   IF coalesce(payload->>'scope','') NOT IN ('none','selected','all') OR jsonb_typeof(payload->'stations') IS DISTINCT FROM 'array'
   OR ((payload->>'scope'='selected') IS DISTINCT FROM (jsonb_array_length(payload->'stations')>0))
   THEN RAISE EXCEPTION 'Invalid scope' USING ERRCODE='22023'; END IF;
   IF payload->>'scope'='all' AND EXISTS(SELECT FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id WHERE ur.user_id=target AND r.role_code='site_attendant' AND (ur.expires_at IS NULL OR ur.expires_at>now()))
   THEN RAISE EXCEPTION 'Attendant requires explicit stations' USING ERRCODE='42501'; END IF;
   UPDATE public.users SET station_scope=payload->>'scope',updated_at=clock_timestamp() WHERE id=target;
   UPDATE public.user_station_assignments SET revoked_at=clock_timestamp() WHERE user_id=target AND revoked_at IS NULL;
   FOR item IN SELECT DISTINCT jsonb_array_elements_text(payload->'stations') LOOP
     IF NOT EXISTS(SELECT FROM public.stations WHERE id=item::uuid AND deleted_at IS NULL) THEN RAISE EXCEPTION 'Unknown station' USING ERRCODE='22023'; END IF;
     INSERT INTO public.user_station_assignments(user_id,station_id,assigned_by,assigned_at) VALUES(target,item::uuid,a,clock_timestamp());
   END LOOP;
 ELSIF op='user.update' THEN
 name:=trim(payload->>'full_name');
 IF name IS NULL OR length(name) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Invalid name' USING ERRCODE='22023'; END IF;
 INSERT INTO public.user_profiles(user_id,full_name) VALUES(target,name) ON CONFLICT(user_id) DO UPDATE SET full_name=excluded.full_name,updated_at=clock_timestamp();
 ELSIF op IN ('user.assign','user.replace') THEN
 IF op='user.replace' THEN
   DELETE FROM public.user_roles WHERE user_id=target AND (expires_at IS NULL OR expires_at>now()) AND role_id IN
   (SELECT id FROM public.roles WHERE (is_system_role=false OR role_code IN ('admin','operator','finance_operator','finance_officer','site_attendant')) AND NOT ((payload->'roles') ? role_code));
 END IF;
 reason:=trim(payload->>'reason');
 IF reason IS NULL OR length(reason) NOT BETWEEN 1 AND 1000 OR jsonb_typeof(payload->'roles') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid assignment' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(payload->'roles') NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'Invalid list' USING ERRCODE='22023'; END IF;
 FOR item IN SELECT DISTINCT jsonb_array_elements_text(payload->'roles') LOOP
 IF item='root_admin' OR (item='site_attendant' AND EXISTS(SELECT FROM public.users WHERE id=target AND station_scope='all')) THEN RAISE EXCEPTION 'Protected role' USING ERRCODE='42501'; END IF;
 SELECT id INTO rid FROM public.roles WHERE role_code=item AND status='active' AND (is_system_role=false OR role_code IN ('admin','operator','finance_operator','finance_officer','site_attendant')) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown role' USING ERRCODE='22023'; END IF;
 INSERT INTO public.user_roles(user_id,role_id,assigned_by) SELECT target,rid,a WHERE NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=target AND role_id=rid AND (expires_at IS NULL OR expires_at>clock_timestamp()));
 END LOOP;
 ELSIF op='override.set' THEN
 reason:=trim(payload->>'reason'); effect:=payload->>'effect';
 IF reason IS NULL OR length(reason) NOT BETWEEN 1 AND 1000 OR effect IS NULL OR effect NOT IN ('allow','deny') THEN RAISE EXCEPTION 'Invalid override' USING ERRCODE='22023'; END IF;
 SELECT id INTO pid FROM public.permissions WHERE permission_code=payload->>'code';
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown permission' USING ERRCODE='P0002'; END IF;
 DELETE FROM public.user_permission_overrides WHERE user_id=target AND permission_id=pid;
 INSERT INTO public.user_permission_overrides(user_id,permission_id,effect,reason,created_by) VALUES(target,pid,effect,reason,a);
 ELSE
 DELETE FROM public.user_permission_overrides WHERE user_id=target AND id=(payload->>'override_id')::uuid;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing override' USING ERRCODE='P0002'; END IF;
 END IF;
 IF op<>'user.update' THEN UPDATE public.user_sessions SET revoked_at=clock_timestamp(),revocation_reason='administrative' WHERE user_id=target AND revoked_at IS NULL; END IF;
 ELSIF op='role.create' THEN
 code:=payload->>'code'; name:=trim(payload->>'name');
 IF code IS NULL OR code IN ('root_admin','individual_driver','fleet_driver','fleet_manager') OR code !~ '^[a-z][a-z0-9_]{1,49}$' OR code='root_admin' OR name IS NULL OR length(name) NOT BETWEEN 1 AND 100 OR length(payload->>'description')>1000 THEN RAISE EXCEPTION 'Invalid role' USING ERRCODE='22023'; END IF;
 INSERT INTO public.roles(id,role_code,role_name,description,is_system_role,status) VALUES(target,code,name,payload->>'description',false,'active');
 ELSE
 SELECT id INTO rid FROM public.roles WHERE id=target FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing role' USING ERRCODE='P0002'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.roles WHERE id=target AND is_system_role=false AND role_code<>'root_admin') THEN RAISE EXCEPTION 'Protected role' USING ERRCODE='42501'; END IF;
 IF op='role.update' THEN
 name:=trim(payload->>'name'); IF name IS NULL OR length(name) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid name' USING ERRCODE='22023'; END IF;
 UPDATE public.roles SET role_name=name,updated_at=clock_timestamp() WHERE id=target;
 ELSIF op='role.delete' THEN
 IF EXISTS(SELECT 1 FROM public.user_roles WHERE role_id=target) THEN RAISE EXCEPTION 'Role assigned' USING ERRCODE='23503'; END IF;
 DELETE FROM public.role_permissions WHERE role_id=target; DELETE FROM public.roles WHERE id=target;
 ELSE
 IF op='role.grant' THEN
 IF jsonb_typeof(payload->'permission_ids') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid list' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(payload->'permission_ids') NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'Invalid list' USING ERRCODE='22023'; END IF;
 FOR item IN SELECT DISTINCT jsonb_array_elements_text(payload->'permission_ids') LOOP
 SELECT id INTO pid FROM public.permissions WHERE id=item::uuid;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown permission' USING ERRCODE='22023'; END IF;
 INSERT INTO public.role_permissions(role_id,permission_id) VALUES(target,pid) ON CONFLICT DO NOTHING;
 END LOOP;
 ELSE
 DELETE FROM public.role_permissions WHERE role_id=target AND permission_id=(payload->>'permission_id')::uuid;
 END IF;
 PERFORM 1 FROM public.users WHERE id IN (SELECT user_id FROM public.user_roles WHERE role_id=target) ORDER BY id FOR UPDATE;
 UPDATE public.user_sessions SET revoked_at=clock_timestamp(),revocation_reason='administrative' WHERE revoked_at IS NULL AND user_id IN (SELECT user_id FROM public.user_roles WHERE role_id=target);
 END IF;
 END IF;
 INSERT INTO public.audit_logs(actor_user_id,action,entity_type,entity_id,new_values) VALUES(a,'iam.manage.'||op,CASE WHEN op LIKE 'role.%' THEN 'role' ELSE 'user' END,target,jsonb_build_object('nonce',nonce,'payload',payload));
 RETURN target;
END $_$;

CREATE OR REPLACE FUNCTION public.dg_iam_credential_signed(a uuid, sid uuid, exp bigint, sig text, nonce uuid, op text, target uuid, payload jsonb) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'pg_temp'
    SET "dgcharge.import_batch" TO ''
    AS $_$
DECLARE perm text; msg text; h text; email_value text; name_value text; phone_value text; role_value text; rid uuid; reason_value text;
BEGIN
 IF a IS NULL OR sid IS NULL OR exp IS NULL OR sig IS NULL OR nonce IS NULL OR target IS NULL OR op IS NULL OR payload IS NULL OR jsonb_typeof(payload)<>'object' OR octet_length(payload::text)>8192 THEN RAISE EXCEPTION 'Invalid request' USING ERRCODE='22023'; END IF;
 msg:='iam.credential|'||a||'|'||sid||'|'||exp||'|'||nonce||'|'||op||'|'||target||'|'||encode(public.digest(convert_to(payload::text,'UTF8'),'sha256'),'hex');
 PERFORM dg_financial_private.verify(a,sid,exp,sig,msg);
 PERFORM pg_advisory_xact_lock(82472002);
 PERFORM dg_financial_private.verify(a,sid,exp,sig,msg);
 perm:=CASE op WHEN 'staff.create' THEN 'user.create' WHEN 'password.reset' THEN 'user.password_reset' END;
 IF perm IS NULL OR NOT EXISTS(SELECT 1 FROM public.users WHERE id=a AND status='active' AND deleted_at IS NULL) OR NOT EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id WHERE ur.user_id=a AND r.role_code='root_admin' AND r.status='active' AND (ur.expires_at IS NULL OR ur.expires_at>clock_timestamp())) THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.permissions p WHERE p.permission_code=perm AND (EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id JOIN public.role_permissions rp ON rp.role_id=r.id WHERE ur.user_id=a AND r.status='active' AND rp.permission_id=p.id AND (ur.expires_at IS NULL OR ur.expires_at>clock_timestamp())) OR EXISTS(SELECT 1 FROM public.user_permission_overrides o WHERE o.user_id=a AND o.permission_id=p.id AND lower(o.effect)='allow' AND (o.expires_at IS NULL OR o.expires_at>clock_timestamp()))) AND NOT EXISTS(SELECT 1 FROM public.user_permission_overrides o WHERE o.user_id=a AND o.permission_id=p.id AND lower(o.effect)='deny' AND (o.expires_at IS NULL OR o.expires_at>clock_timestamp()))) THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;

 h:=payload->>'password_hash';
 IF h IS NULL OR length(h)>512 OR h !~ '^\$argon2id\$v=19\$m=[0-9]+,t=[0-9]+,p=[0-9]+\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$' THEN RAISE EXCEPTION 'Invalid password hash' USING ERRCODE='22023'; END IF;
 INSERT INTO public.dg_iam_management_nonces VALUES(a,nonce,to_timestamp(exp)) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RAISE EXCEPTION 'Replay rejected' USING ERRCODE='42501'; END IF;
 IF op='staff.create' THEN
 email_value:=lower(trim(payload->>'email')); name_value:=trim(payload->>'full_name'); phone_value:=payload->>'phone';
 IF email_value IS NULL OR length(email_value)>255 OR email_value !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR name_value IS NULL OR length(name_value) NOT BETWEEN 1 AND 150 OR (phone_value IS NOT NULL AND phone_value !~ '^\+?[0-9]{7,15}$') OR jsonb_typeof(payload->'roles') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid staff data' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(payload->'roles') NOT BETWEEN 1 AND 5 THEN RAISE EXCEPTION 'Invalid roles' USING ERRCODE='22023'; END IF;
 LOCK TABLE public.users IN SHARE ROW EXCLUSIVE MODE;
 IF EXISTS(SELECT 1 FROM public.users WHERE lower(email)=email_value) THEN RAISE EXCEPTION 'Email exists' USING ERRCODE='23505'; END IF;
 INSERT INTO public.users(id,email,phone,password_hash,status) VALUES(target,email_value,phone_value,h,'active');
 INSERT INTO public.user_profiles(user_id,full_name) VALUES(target,name_value);
 FOR role_value IN SELECT DISTINCT jsonb_array_elements_text(payload->'roles') LOOP
 IF role_value IS NULL OR role_value='root_admin' OR NOT EXISTS(SELECT FROM public.roles WHERE role_code=role_value AND status='active' AND is_system_role=false) AND role_value NOT IN ('admin','operator','finance_operator','finance_officer','site_attendant') THEN RAISE EXCEPTION 'Forbidden staff role' USING ERRCODE='42501'; END IF;
 SELECT id INTO STRICT rid FROM public.roles WHERE role_code=role_value AND status='active';
 INSERT INTO public.user_roles(user_id,role_id,assigned_by) VALUES(target,rid,a);
 END LOOP;
 INSERT INTO public.audit_logs(actor_user_id,action,entity_type,entity_id,new_values) VALUES(a,'user.create','user',target,jsonb_build_object('roles',payload->'roles','nonce',nonce));
 ELSE
 reason_value:=trim(payload->>'reason');
 IF reason_value IS NULL OR length(reason_value) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Invalid reason' USING ERRCODE='22023'; END IF;
 IF a=target OR NOT EXISTS(SELECT 1 FROM public.users WHERE id=target AND deleted_at IS NULL FOR UPDATE) OR EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id WHERE ur.user_id=target AND r.role_code='root_admin') THEN RAISE EXCEPTION 'Protected target' USING ERRCODE='42501'; END IF;
 UPDATE public.users SET password_hash=h,updated_at=clock_timestamp() WHERE id=target;
 UPDATE public.user_sessions SET revoked_at=clock_timestamp() WHERE user_id=target AND revoked_at IS NULL;
 INSERT INTO public.audit_logs(actor_user_id,action,entity_type,entity_id,new_values) VALUES(a,'user.password_reset','user',target,jsonb_build_object('reason',reason_value,'nonce',nonce));
 END IF;
 RETURN target;
END $_$;

CREATE OR REPLACE FUNCTION public.dg_cash_actor(p_actor uuid, p_role text, p_perm text, p_station uuid) RETURNS boolean
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'pg_temp'
    AS $$
 SELECT EXISTS(SELECT 1 FROM public.users u JOIN public.user_roles ur ON ur.user_id=u.id JOIN public.roles r ON r.id=ur.role_id WHERE u.id=p_actor AND u.status='active' AND u.deleted_at IS NULL AND r.role_code=p_role AND r.status='active' AND (ur.expires_at IS NULL OR ur.expires_at>now()) AND EXISTS(SELECT FROM public.stations s WHERE s.id=p_station AND s.deleted_at IS NULL)
 AND ((u.station_scope='selected' AND EXISTS(SELECT FROM public.user_station_assignments x WHERE x.user_id=u.id AND x.station_id=p_station AND x.revoked_at IS NULL))
 OR (u.station_scope='all' AND NOT EXISTS(SELECT FROM public.user_roles ar JOIN public.roles rr ON rr.id=ar.role_id WHERE ar.user_id=u.id AND rr.role_code='site_attendant' AND (ar.expires_at IS NULL OR ar.expires_at>now()))))) AND EXISTS(SELECT 1 FROM public.permissions p WHERE p.permission_code=p_perm AND (EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id JOIN public.role_permissions rp ON rp.role_id=r.id WHERE ur.user_id=p_actor AND r.status='active' AND (ur.expires_at IS NULL OR ur.expires_at>now()) AND rp.permission_id=p.id) OR EXISTS(SELECT 1 FROM public.user_permission_overrides o WHERE o.user_id=p_actor AND o.permission_id=p.id AND o.effect='allow' AND (o.expires_at IS NULL OR o.expires_at>now()))) AND NOT EXISTS(SELECT 1 FROM public.user_permission_overrides o WHERE o.user_id=p_actor AND o.permission_id=p.id AND o.effect='deny' AND (o.expires_at IS NULL OR o.expires_at>now())));
$$;

COMMIT;
