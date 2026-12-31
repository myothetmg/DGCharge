BEGIN;
DO $$ BEGIN IF current_database()<>'dgcharge' OR to_regprocedure('public.dg_dm02_identify(text,inet)') IS NOT NULL THEN RAISE EXCEPTION 'Unexpected database or existing module'; END IF; END $$;
CREATE FUNCTION public.dg_dm02_identify(p text, ip inet) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u record; n bigint; a boolean; b boolean; codes text[];
BEGIN
 IF p IS NULL OR p !~ '^\+959[0-9]{7,9}$' OR ip IS NULL OR masklen(ip)<>(CASE WHEN family(ip)=4 THEN 32 ELSE 128 END) THEN RAISE EXCEPTION 'Invalid input' USING ERRCODE='22023'; END IF;
 a:=public.dg_otp_rate('dm02-identify-phone:'||p,10); b:=public.dg_otp_rate('dm02-identify-ip:'||host(ip),100);
 IF NOT a OR NOT b THEN RETURN 'limit'; END IF;
 SELECT count(*) INTO n FROM public.users WHERE regexp_replace(phone,'[ -]','','g') IN (p,substr(p,2),'0'||substr(p,4));
 IF n=0 THEN RETURN 'register'; END IF;
 IF n<>1 THEN RETURN 'unavailable'; END IF;
 SELECT x.id,x.status,x.deleted_at,x.password_hash IS NOT NULL AS has_password,x.phone_verified_at,d.driver_type,d.driver_status,d.deactivated_at,i.status AS identity_status,i.deleted_at AS identity_deleted,m.status AS membership_status INTO u FROM public.users x JOIN public.drivers d ON d.user_id=x.id JOIN public.account_identities i ON i.id=x.id JOIN public.account_memberships m ON m.account_id=x.id AND m.account_type='driver' WHERE regexp_replace(x.phone,'[ -]','','g') IN (p,substr(p,2),'0'||substr(p,4));
 IF NOT FOUND OR u.deleted_at IS NOT NULL OR u.identity_deleted IS NOT NULL OR u.deactivated_at IS NOT NULL OR u.driver_type NOT IN ('individual','fleet') THEN RETURN 'unavailable'; END IF;
 SELECT array_agg(DISTINCT r.role_code::text) INTO codes FROM public.user_roles ur JOIN public.roles r ON r.id=ur.role_id WHERE ur.user_id=u.id AND r.status='active' AND (ur.expires_at IS NULL OR ur.expires_at>now());
 IF codes IS DISTINCT FROM ARRAY[CASE WHEN u.driver_type='fleet' THEN 'fleet_driver' ELSE 'individual_driver' END] THEN RETURN 'unavailable'; END IF;
 IF u.status='inactive' AND u.driver_status='inactive' AND u.identity_status='inactive' AND u.membership_status='inactive' AND NOT u.has_password AND u.phone_verified_at IS NULL THEN RETURN 'activate'; END IF;
 IF u.status='active' AND u.driver_status='active' AND u.identity_status='active' AND u.membership_status='active' AND u.has_password AND u.phone_verified_at IS NOT NULL THEN RETURN 'login'; END IF;
 RETURN 'unavailable';
END $$;
REVOKE ALL ON FUNCTION public.dg_dm02_identify(text,inet) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dg_dm02_identify(text,inet) TO dgcharge_auth_login;
COMMIT;
