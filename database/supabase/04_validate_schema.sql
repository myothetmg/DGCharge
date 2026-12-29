-- Run after schema and reference data restoration, within the same transaction.
REVOKE CREATE ON SCHEMA public FROM dgcharge_iam_owner, dgcharge_inventory_owner,
    dgcharge_ledger_owner, dgcharge_payment_owner, dgcharge_revenue_owner, dgcharge_wallet_owner;

DO $$
BEGIN
    IF (SELECT count(*) FROM pg_tables WHERE schemaname IN ('public','dg_financial_private')) <> 170
       OR (SELECT count(*) FROM pg_constraint WHERE contype='p' AND connamespace IN ('public'::regnamespace,'dg_financial_private'::regnamespace)) <> 170
       OR (SELECT count(*) FROM pg_constraint WHERE contype='f' AND connamespace IN ('public'::regnamespace,'dg_financial_private'::regnamespace)) <> 279
       OR (SELECT count(*) FROM pg_indexes WHERE schemaname IN ('public','dg_financial_private')) <> 533
       OR (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN (
            SELECT oid FROM pg_class WHERE relnamespace IN ('public'::regnamespace,'dg_financial_private'::regnamespace))) <> 18 THEN
        RAISE EXCEPTION 'DGCharge schema object counts differ from the full backup';
    END IF;
    IF (SELECT count(*) FROM public.roles) <> 9 OR (SELECT count(*) FROM public.permissions) <> 70
       OR (SELECT count(*) FROM public.role_permissions) <> 96 OR
       (SELECT count(*) FROM public.role_account_types) <> 9 OR
       (SELECT count(*) FROM public.ocpp_protocol_versions) <> 2 THEN
        RAISE EXCEPTION 'DGCharge reference data does not match the reviewed export';
    END IF;
    IF EXISTS (SELECT 1 FROM public.users) OR EXISTS (SELECT 1 FROM public.user_sessions)
       OR EXISTS (SELECT 1 FROM dg_financial_private.signing_key) THEN
        RAISE EXCEPTION 'Existing account, session, or signing-key data must not be in the demo migration';
    END IF;
    IF NOT has_function_privilege('dgcharge_auth_login','public.dg_auth_lookup(text,text)','EXECUTE')
       OR has_table_privilege('dgcharge_auth_login','public.users','SELECT')
       OR has_function_privilege('dgcharge_app','public.dg_auth_lookup(text,text)','EXECUTE') THEN
        RAISE EXCEPTION 'Authentication privileges differ from intended role isolation';
    END IF;
    IF NOT has_function_privilege('dgcharge_revenue_owner','extensions.digest(bytea,text)','EXECUTE')
       OR NOT has_function_privilege('dgcharge_revenue_owner','extensions.hmac(bytea,bytea,text)','EXECUTE') THEN
        RAISE EXCEPTION 'Revenue owner cannot access the required pgcrypto functions';
    END IF;
END $$;
