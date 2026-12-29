\set ON_ERROR_STOP on
BEGIN READ ONLY;
DO $checks$
BEGIN
 IF current_database()<>'dgcharge' OR inet_server_port()<>5432 OR
 (SELECT system_identifier::text FROM pg_control_system())<>'7721773128836526484'
 OR pg_is_in_recovery() THEN RAISE EXCEPTION 'Unexpected database'; END IF;
 IF NOT EXISTS(SELECT FROM pg_attribute WHERE attrelid='public.users'::regclass AND attname='station_scope' AND attnotnull AND NOT attisdropped)
 OR (SELECT count(*) FROM public.permissions WHERE permission_code IN ('cash.report','cash.verify'))<>2
 OR NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid='public.users'::regclass AND tgname='dg_scope_write' AND tgenabled='O')
 OR has_function_privilege('public','public.dg_guard_scope()','execute')
 OR has_function_privilege('dgcharge_app','public.dg_guard_scope()','execute')
 OR (SELECT count(*) FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname LIKE 'dg_iam_%signed' AND prosecdef AND pg_get_userbyid(proowner)='dgcharge_iam_owner' AND array_to_string(proconfig,',') LIKE '%search_path=pg_catalog, pg_temp%' AND NOT has_function_privilege('public',oid,'execute'))<>5
 OR (SELECT count(*) FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('dg_iam_change_signed','dg_iam_revoke_sessions_signed') AND prosrc LIKE '%dg_iam_management_nonces%')<>2
 THEN RAISE EXCEPTION 'Migration verification failed'; END IF;
END $checks$;
SELECT current_database(),inet_server_addr(),inet_server_port(),(SELECT count(*) FROM public.users) users,(SELECT count(*) FROM public.permissions) permissions,(SELECT count(*) FROM public.wallet_transactions) ledger_rows;
COMMIT;