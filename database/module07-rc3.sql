BEGIN;
SET LOCAL lock_timeout='10s';
LOCK TABLE public.wallets, public.wallet_accounts, public.wallet_transactions, public.wallet_holds, public.wallet_hold_transactions, public.audit_logs IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.wallet_holds) OR EXISTS(SELECT 1 FROM public.wallet_hold_transactions) OR EXISTS(SELECT 1 FROM public.wallet_accounts WHERE held_balance<>0) THEN RAISE EXCEPTION 'RC3 requires empty hold baseline'; END IF;
 IF to_regprocedure('public.dg_post_wallet_rc2(uuid,text,bigint,text,uuid,text,uuid)') IS NULL THEN RAISE EXCEPTION 'RC2 required'; END IF;
END $$;
ALTER TABLE public.wallet_holds ALTER status SET NOT NULL, ALTER expires_at SET NOT NULL,
 ADD CONSTRAINT dg_rc3_hold_status CHECK (status IN ('active','partially_captured','partially_released','captured','released','expired')),
 ADD CONSTRAINT dg_rc3_hold_state CHECK (CASE WHEN status='active' THEN captured_amount=0 AND released_amount=0 WHEN status='partially_captured' THEN captured_amount>0 AND captured_amount+released_amount<hold_amount WHEN status='partially_released' THEN released_amount>0 AND captured_amount+released_amount<hold_amount WHEN status='captured' THEN captured_amount=hold_amount ELSE captured_amount+released_amount=hold_amount AND released_amount>0 END);
ALTER TABLE public.wallet_hold_transactions ALTER wallet_hold_id SET NOT NULL, ALTER event_type SET NOT NULL, ALTER amount SET NOT NULL, ALTER idempotency_key SET NOT NULL,
 ADD COLUMN actor_id uuid NOT NULL REFERENCES public.users(id), ADD COLUMN request_payload jsonb NOT NULL, ADD COLUMN result_payload jsonb NOT NULL,
 ADD CONSTRAINT dg_rc3_event_valid CHECK(amount>0 AND event_type IN ('reserve','capture','release','expire'));
CREATE INDEX dg_rc3_hold_account_idx ON public.wallet_holds(wallet_account_id);
GRANT SELECT ON public.wallet_holds,public.wallet_hold_transactions TO dgcharge_ledger_owner;
GRANT INSERT(id,wallet_id,wallet_account_id,session_id,payment_id,hold_amount,status,expires_at) ON public.wallet_holds TO dgcharge_ledger_owner;
GRANT UPDATE(captured_amount,released_amount,status,updated_at) ON public.wallet_holds TO dgcharge_ledger_owner;
GRANT UPDATE(held_balance) ON public.wallet_accounts TO dgcharge_ledger_owner;
GRANT INSERT(id,wallet_hold_id,event_type,amount,reference_id,idempotency_key,actor_id,request_payload,result_payload) ON public.wallet_hold_transactions TO dgcharge_ledger_owner;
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

    IF EXISTS (SELECT 1 FROM public.wallet_hold_transactions WHERE idempotency_key=p_key) THEN
        RAISE EXCEPTION 'Hold key conflict' USING ERRCODE='23505';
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
    SET available_balance = next_balance - a.held_balance,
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


CREATE FUNCTION public.dg_wallet_hold_rc3(p_operation text,p_wallet uuid,p_hold uuid,p_amount bigint,p_expires timestamptz,p_session uuid,p_payment uuid,p_key text,p_actor uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp SET dgcharge.import_batch='' AS $$
DECLARE w public.wallets%ROWTYPE; a public.wallet_accounts%ROWTYPE; h public.wallet_holds%ROWTYPE; e public.wallet_hold_transactions%ROWTYPE; t public.wallet_transactions%ROWTYPE;
 req jsonb; result jsonb; event_id uuid:=gen_random_uuid(); n bigint; remaining bigint; av bigint; held bigint; bal bigint; seq bigint; st text;
BEGIN
 IF p_operation IS NULL OR p_operation NOT IN ('reserve','capture','release','expire') OR p_wallet IS NULL OR p_actor IS NULL OR p_key IS NULL OR p_key !~ '^[A-Za-z0-9:_-]{16,100}$' THEN RAISE EXCEPTION 'Invalid hold request' USING ERRCODE='22023'; END IF;
 IF p_operation='reserve' THEN
  IF p_hold IS NOT NULL OR p_amount IS NULL OR p_amount<=0 OR p_expires IS NULL OR NOT isfinite(p_expires) THEN RAISE EXCEPTION 'Invalid reserve request' USING ERRCODE='22023'; END IF;
 ELSE
  IF p_hold IS NULL OR p_expires IS NOT NULL OR p_session IS NOT NULL OR p_payment IS NOT NULL OR (p_operation='expire' AND p_amount IS NOT NULL) OR (p_operation<>'expire' AND (p_amount IS NULL OR p_amount<=0)) THEN RAISE EXCEPTION 'Invalid hold mutation' USING ERRCODE='22023'; END IF;
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_key,7202));
 IF NOT EXISTS(SELECT 1 FROM public.users WHERE id=p_actor AND status='active' AND deleted_at IS NULL) THEN RAISE EXCEPTION 'Invalid actor' USING ERRCODE='22023'; END IF;
 req:=jsonb_build_object('operation',p_operation,'wallet',p_wallet,'hold',p_hold,'amount',p_amount::text,'expires',extract(epoch FROM p_expires)::text,'session',p_session,'payment',p_payment,'actor',p_actor);
 SELECT * INTO e FROM public.wallet_hold_transactions WHERE idempotency_key=p_key;
 IF FOUND THEN
  IF e.request_payload IS DISTINCT FROM req THEN RAISE EXCEPTION 'Idempotency conflict' USING ERRCODE='23505'; END IF;
  RETURN e.result_payload || jsonb_build_object('replayed',true);
 END IF;
 IF EXISTS(SELECT 1 FROM public.wallet_transactions WHERE idempotency_key=p_key) THEN RAISE EXCEPTION 'Ledger key conflict' USING ERRCODE='23505'; END IF;
 SELECT * INTO w FROM public.wallets WHERE id=p_wallet FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Wallet missing' USING ERRCODE='P0002'; END IF;
 SELECT * INTO a FROM public.wallet_accounts WHERE wallet_id=p_wallet AND account_code='MAIN' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Account missing' USING ERRCODE='P0002'; END IF;
 IF w.status='closed' OR a.status='closed' OR (p_operation='reserve' AND (w.status<>'active' OR a.status<>'active')) THEN RAISE EXCEPTION 'Wallet unavailable' USING ERRCODE='55000'; END IF;
 av:=a.available_balance; held:=a.held_balance; bal:=a.ledger_balance; seq:=a.last_posting_sequence;
 IF p_operation='reserve' THEN
  IF p_expires<=clock_timestamp() OR av<p_amount THEN RAISE EXCEPTION 'Invalid expiry or insufficient funds' USING ERRCODE='55000'; END IF;
  n:=p_amount; av:=av-n; held:=held+n;
  INSERT INTO public.wallet_holds(id,wallet_id,wallet_account_id,session_id,payment_id,hold_amount,status,expires_at) VALUES(gen_random_uuid(),p_wallet,a.id,p_session,p_payment,n,'active',p_expires) RETURNING * INTO h;
 ELSE
  SELECT * INTO h FROM public.wallet_holds WHERE id=p_hold AND wallet_id=p_wallet AND wallet_account_id=a.id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Hold missing' USING ERRCODE='P0002'; END IF;
  remaining:=h.hold_amount-h.captured_amount-h.released_amount;
  IF remaining<=0 THEN RAISE EXCEPTION 'Hold closed' USING ERRCODE='55000'; END IF;
  IF p_operation='expire' THEN
   IF h.session_id IS NOT NULL OR h.payment_id IS NOT NULL OR h.expires_at>clock_timestamp() THEN RAISE EXCEPTION 'Hold not eligible for expiry' USING ERRCODE='55000'; END IF;
   n:=remaining;
  ELSE n:=p_amount; END IF;
  IF n>remaining OR n>held THEN RAISE EXCEPTION 'Hold amount exceeded' USING ERRCODE='55000'; END IF;
  held:=held-n;
  IF p_operation='capture' THEN
   bal:=bal-n; seq:=seq+1; h.captured_amount:=h.captured_amount+n;
   INSERT INTO public.wallet_transactions(wallet_id,wallet_account_id,transaction_type,direction,amount,balance_before,balance_after,reference_type,reference_id,idempotency_key,created_by,posting_sequence) VALUES(p_wallet,a.id,'charging','debit',n,a.ledger_balance,bal,'wallet_hold',h.id,p_key,p_actor,seq) RETURNING * INTO t;
   INSERT INTO public.audit_logs(actor_user_id,action,entity_type,entity_id,new_values) VALUES(p_actor,'wallet.ledger.post','wallet_transactions',t.id,jsonb_build_object('wallet_id',p_wallet,'direction','debit','amount',n::text,'balance_after',bal::text,'posting_sequence',seq::text));
  ELSE av:=av+n; h.released_amount:=h.released_amount+n; END IF;
  st:=CASE WHEN p_operation='expire' THEN 'expired' WHEN h.captured_amount=h.hold_amount THEN 'captured' WHEN n=remaining THEN 'released' WHEN p_operation='capture' THEN 'partially_captured' ELSE 'partially_released' END;
  UPDATE public.wallet_holds SET captured_amount=h.captured_amount,released_amount=h.released_amount,status=st,updated_at=now() WHERE id=h.id RETURNING * INTO h;
 END IF;
 UPDATE public.wallet_accounts SET available_balance=av,held_balance=held,ledger_balance=bal,last_posting_sequence=seq,updated_at=now() WHERE id=a.id;
 result:=jsonb_build_object('event_id',event_id,'hold_id',h.id,'wallet_id',p_wallet,'status',h.status,'amount',n::text,'remaining',(h.hold_amount-h.captured_amount-h.released_amount)::text,'available_balance',av::text,'held_balance',held::text,'ledger_balance',bal::text,'transaction_id',t.id,'replayed',false);
 INSERT INTO public.wallet_hold_transactions(id,wallet_hold_id,event_type,amount,reference_id,idempotency_key,actor_id,request_payload,result_payload) VALUES(event_id,h.id,p_operation,n,t.id,p_key,p_actor,req,result);
 INSERT INTO public.audit_logs(actor_user_id,action,entity_type,entity_id,new_values) VALUES(p_actor,'wallet.hold.'||p_operation,'wallet_hold_transactions',event_id,result);
 RETURN result;
END $$;
ALTER FUNCTION public.dg_wallet_hold_rc3(text,uuid,uuid,bigint,timestamptz,uuid,uuid,text,uuid) OWNER TO dgcharge_ledger_owner;
REVOKE ALL ON FUNCTION public.dg_wallet_hold_rc3(text,uuid,uuid,bigint,timestamptz,uuid,uuid,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dg_wallet_hold_rc3(text,uuid,uuid,bigint,timestamptz,uuid,uuid,text,uuid) TO dgcharge_app;
CREATE FUNCTION public.dg_guard_hold_audit_rc3() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$ BEGIN
 IF lower(btrim(coalesce(NEW.action,''))) LIKE 'wallet.hold.%' OR lower(btrim(coalesce(NEW.entity_type,'')))='wallet_hold_transactions' THEN
 IF current_user<>'dgcharge_ledger_owner' THEN RAISE EXCEPTION 'Direct hold audit denied' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.wallet_hold_transactions e WHERE e.id=NEW.entity_id AND e.actor_id=NEW.actor_user_id AND NEW.action='wallet.hold.'||e.event_type AND NEW.entity_type='wallet_hold_transactions' AND NEW.new_values=e.result_payload) THEN RAISE EXCEPTION 'Invalid hold audit' USING ERRCODE='23514'; END IF;
 END IF; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.dg_guard_hold_audit_rc3() FROM PUBLIC;
CREATE TRIGGER dg_guard_hold_audit_rc3 BEFORE INSERT ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION public.dg_guard_hold_audit_rc3();
ALTER TABLE public.audit_logs ENABLE ALWAYS TRIGGER dg_guard_hold_audit_rc3;
CREATE UNIQUE INDEX dg_rc3_hold_audit_unique ON public.audit_logs(entity_id) WHERE entity_type='wallet_hold_transactions';
COMMIT;
