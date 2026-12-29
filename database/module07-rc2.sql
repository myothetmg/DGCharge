BEGIN;
SET LOCAL lock_timeout = '10s';
LOCK TABLE public.wallets, public.wallet_accounts, public.wallet_transactions, public.audit_logs IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM public.wallet_transactions) OR EXISTS (SELECT 1 FROM public.wallet_accounts WHERE ledger_balance<>0 OR held_balance<>0 OR available_balance<>0) OR EXISTS (SELECT 1 FROM public.audit_logs WHERE lower(btrim(action))='wallet.ledger.post' OR lower(btrim(entity_type))='wallet_transactions') THEN RAISE EXCEPTION 'RC2 requires zero ledger baseline'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='dgcharge_ledger_owner') THEN
 CREATE ROLE dgcharge_ledger_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
 END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='dgcharge_ledger_owner' AND (rolcanlogin OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR rolinherit)) OR EXISTS (SELECT 1 FROM pg_auth_members WHERE roleid='dgcharge_ledger_owner'::regrole OR member='dgcharge_ledger_owner'::regrole) THEN RAISE EXCEPTION 'Unsafe ledger owner role'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.wallet_transactions'::regclass AND tgname='dg_wallet_immutable' AND tgtype=58 AND tgenabled IN ('O','A')) THEN RAISE EXCEPTION 'Missing immutable ledger trigger'; END IF;
END $$;
ALTER TABLE public.wallet_transactions ALTER idempotency_key SET NOT NULL, ALTER transaction_type SET NOT NULL, ALTER reference_type SET NOT NULL, ALTER reference_id SET NOT NULL, ALTER created_by SET NOT NULL;
ALTER TABLE public.wallet_accounts ADD COLUMN last_posting_sequence bigint NOT NULL DEFAULT 0, ADD CONSTRAINT dg_wallet_last_sequence_valid CHECK(last_posting_sequence>=0);
ALTER TABLE public.wallet_transactions ADD COLUMN posting_sequence bigint NOT NULL, ADD CONSTRAINT dg_wallet_posting_sequence_valid CHECK(posting_sequence>0), ADD CONSTRAINT dg_wallet_posting_sequence_unique UNIQUE(wallet_account_id,posting_sequence);
GRANT USAGE ON SCHEMA public TO dgcharge_ledger_owner;
GRANT SELECT(id,status,deleted_at) ON public.users TO dgcharge_ledger_owner;
GRANT SELECT ON public.wallets,public.wallet_accounts,public.wallet_transactions TO dgcharge_ledger_owner;
GRANT UPDATE(id) ON public.wallets TO dgcharge_ledger_owner;
GRANT UPDATE(available_balance,ledger_balance,updated_at,last_posting_sequence) ON public.wallet_accounts TO dgcharge_ledger_owner;
GRANT INSERT(wallet_id,wallet_account_id,transaction_type,direction,amount,balance_before,balance_after,reference_type,reference_id,idempotency_key,created_by,posting_sequence) ON public.wallet_transactions TO dgcharge_ledger_owner;
GRANT INSERT(actor_user_id,action,entity_type,entity_id,new_values) ON public.audit_logs TO dgcharge_ledger_owner;
CREATE OR REPLACE FUNCTION public.dg_post_wallet_rc2(p_wallet uuid, p_direction text, p_amount bigint, p_reference_type text, p_reference uuid, p_key text, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
 SET "dgcharge.import_batch" TO ''
AS $function$

DECLARE
    w public.wallets%ROWTYPE;
    a public.wallet_accounts%ROWTYPE;
    t public.wallet_transactions%ROWTYPE;

    next_balance bigint;
    next_sequence bigint;

BEGIN

    -- Input validation

    IF p_wallet IS NULL
       OR p_direction IS NULL
       OR p_direction NOT IN ('credit', 'debit')
       OR p_amount IS NULL
       OR p_amount <= 0
       OR p_reference_type IS NULL
       OR p_reference_type NOT IN (
           'topup',
           'charging',
           'refund',
           'adjustment',
           'reversal'
       )
       OR p_reference IS NULL
       OR p_actor IS NULL
       OR p_key IS NULL
       OR p_key !~ '^[A-Za-z0-9:_-]{16,100}$'
    THEN
        RAISE EXCEPTION 'Invalid ledger input'
            USING ERRCODE = '22023';
    END IF;

    -- Idempotency lock

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(p_key, 7202)
    );

    -- Validate actor before replay

    IF NOT EXISTS (
        SELECT 1
        FROM public.users
        WHERE id = p_actor
          AND status = 'active'
          AND deleted_at IS NULL
    ) THEN
        RAISE EXCEPTION 'Invalid actor'
            USING ERRCODE = '22023';
    END IF;

    -- Exact replay

    SELECT *
    INTO t
    FROM public.wallet_transactions
    WHERE idempotency_key = p_key;

    IF FOUND THEN

        IF t.wallet_id IS DISTINCT FROM p_wallet
           OR t.direction IS DISTINCT FROM p_direction
           OR t.amount IS DISTINCT FROM p_amount
           OR t.reference_type IS DISTINCT FROM p_reference_type
           OR t.reference_id IS DISTINCT FROM p_reference
           OR t.created_by IS DISTINCT FROM p_actor
        THEN
            RAISE EXCEPTION 'Idempotency conflict'
                USING ERRCODE = '23505';
        END IF;

        RETURN jsonb_build_object(
            'transaction_id', t.id,
            'wallet_id', t.wallet_id,
            'amount', t.amount::text,
            'balance_before', t.balance_before::text,
            'balance_after', t.balance_after::text,
            'posting_sequence', t.posting_sequence::text,
            'replayed', true
        );

    END IF;

    -- Wallet row lock

    SELECT *
    INTO w
    FROM public.wallets
    WHERE id = p_wallet
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Wallet not found'
            USING ERRCODE = 'P0002';
    END IF;

    -- Account row lock

    SELECT *
    INTO a
    FROM public.wallet_accounts
    WHERE wallet_id = p_wallet
      AND account_code = 'MAIN'
    FOR UPDATE;

    IF NOT FOUND
       OR w.status <> 'active'
       OR a.status <> 'active'
       OR a.held_balance <> 0
    THEN
        RAISE EXCEPTION 'Wallet unavailable'
            USING ERRCODE = '55000';
    END IF;

    -- Insufficient balance

    IF p_direction = 'debit'
       AND a.available_balance < p_amount
    THEN
        RAISE EXCEPTION 'Insufficient balance'
            USING ERRCODE = '55000';
    END IF;

    -- Calculate balance and sequence

    next_balance :=
        CASE
            WHEN p_direction = 'credit'
                THEN a.ledger_balance + p_amount
            ELSE a.ledger_balance - p_amount
        END;

    next_sequence :=
        a.last_posting_sequence + 1;

    -- Append ledger transaction

    INSERT INTO public.wallet_transactions (
        wallet_id,
        wallet_account_id,
        transaction_type,
        direction,
        amount,
        balance_before,
        balance_after,
        reference_type,
        reference_id,
        idempotency_key,
        created_by,
        posting_sequence
    )
    VALUES (
        p_wallet,
        a.id,
        p_reference_type,
        p_direction,
        p_amount,
        a.ledger_balance,
        next_balance,
        p_reference_type,
        p_reference,
        p_key,
        p_actor,
        next_sequence
    )
    RETURNING * INTO t;

    -- Atomic balance and sequence update

    UPDATE public.wallet_accounts
    SET available_balance = next_balance,
        ledger_balance = next_balance,
        last_posting_sequence = next_sequence,
        updated_at = now()
    WHERE id = a.id;

    -- Atomic audit record

    INSERT INTO public.audit_logs (
        actor_user_id,
        action,
        entity_type,
        entity_id,
        new_values
    )
    VALUES (
        p_actor,
        'wallet.ledger.post',
        'wallet_transactions',
        t.id,
        jsonb_build_object(
            'wallet_id', p_wallet,
            'direction', p_direction,
            'amount', p_amount::text,
            'balance_after', next_balance::text,
            'posting_sequence', next_sequence::text
        )
    );

    RETURN jsonb_build_object(
        'transaction_id', t.id,
        'wallet_id', t.wallet_id,
        'amount', t.amount::text,
        'balance_before', t.balance_before::text,
        'balance_after', t.balance_after::text,
        'posting_sequence', t.posting_sequence::text,
        'replayed', false
    );

END;
$function$;

CREATE OR REPLACE FUNCTION public.dg_guard_ledger_audit_rc2()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
BEGIN

    IF lower(btrim(coalesce(NEW.action, '')))
           = 'wallet.ledger.post'
       OR lower(btrim(coalesce(NEW.entity_type, '')))
           = 'wallet_transactions'
    THEN

        IF current_user <> 'dgcharge_ledger_owner' THEN
            RAISE EXCEPTION
                'Direct financial ledger audit insertion denied'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.action IS DISTINCT FROM 'wallet.ledger.post'
           OR NEW.entity_type IS DISTINCT FROM
               'wallet_transactions'
           OR NEW.entity_id IS NULL
           OR NEW.actor_user_id IS NULL
        THEN
            RAISE EXCEPTION
                'Invalid financial ledger audit'
                USING ERRCODE = '23514';
        END IF;

        IF NOT EXISTS (
            SELECT 1
            FROM public.wallet_transactions wt
            WHERE wt.id = NEW.entity_id
              AND wt.created_by = NEW.actor_user_id
        ) THEN
            RAISE EXCEPTION
                'Financial audit transaction mismatch'
                USING ERRCODE = '23514';
        END IF;

    END IF;

    RETURN NEW;

END;
$function$;
ALTER FUNCTION public.dg_post_wallet_rc2(uuid,text,bigint,text,uuid,text,uuid) OWNER TO dgcharge_ledger_owner;
REVOKE ALL ON FUNCTION public.dg_post_wallet_rc2(uuid,text,bigint,text,uuid,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dg_post_wallet_rc2(uuid,text,bigint,text,uuid,text,uuid) TO dgcharge_app;
REVOKE ALL ON FUNCTION public.dg_guard_ledger_audit_rc2() FROM PUBLIC;
CREATE TRIGGER dg_guard_ledger_audit_rc2 BEFORE INSERT ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION public.dg_guard_ledger_audit_rc2();
ALTER TABLE public.audit_logs ENABLE ALWAYS TRIGGER dg_guard_ledger_audit_rc2;
CREATE UNIQUE INDEX dg_ledger_audit_entity_unique ON public.audit_logs(entity_id) WHERE action='wallet.ledger.post';
COMMIT;
