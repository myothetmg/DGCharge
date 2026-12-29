BEGIN;
-- Fail closed: this initial migration is for an empty wallet baseline only.
LOCK TABLE public.wallets, public.wallet_accounts IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.wallets) OR EXISTS(SELECT 1 FROM public.wallet_accounts) THEN RAISE EXCEPTION 'RC1 requires empty wallet baseline; review existing records'; END IF; END $$;
ALTER TABLE public.wallets ALTER wallet_code SET NOT NULL, ALTER wallet_type SET NOT NULL, ALTER currency_code SET NOT NULL, ALTER status SET NOT NULL,
 ADD CONSTRAINT dg_wallet_type_owner CHECK ((wallet_type='personal' AND owner_driver_id IS NOT NULL AND owner_fleet_id IS NULL) OR (wallet_type='fleet' AND owner_fleet_id IS NOT NULL AND owner_driver_id IS NULL)),
 ADD CONSTRAINT dg_wallet_status CHECK (status IN ('active','frozen','closed'));
CREATE UNIQUE INDEX dg_wallet_driver_unique ON public.wallets(owner_driver_id) WHERE owner_driver_id IS NOT NULL;
CREATE UNIQUE INDEX dg_wallet_fleet_unique ON public.wallets(owner_fleet_id) WHERE owner_fleet_id IS NOT NULL;
ALTER TABLE public.wallet_accounts ALTER currency_code SET NOT NULL, ALTER status SET NOT NULL,
 ADD CONSTRAINT dg_wallet_main_account CHECK (account_code='MAIN'), ADD CONSTRAINT dg_wallet_account_status CHECK (status IN ('active','frozen','closed'));
-- No balance column INSERT/UPDATE privilege. Defaults initialize zero balances.
GRANT INSERT(id,wallet_code,wallet_type,owner_driver_id,owner_fleet_id,currency_code,status), UPDATE(status,updated_at) ON public.wallets TO dgcharge_app;
GRANT INSERT(wallet_id,account_code,currency_code,status), UPDATE(status,updated_at) ON public.wallet_accounts TO dgcharge_app;
INSERT INTO public.permissions(permission_code,module_code,action_code,description) VALUES
 ('wallet.view','wallet','view','Root wallet inquiry'),('wallet.create','wallet','create','Create zero balance wallet'),('wallet.status.update','wallet','status.update','Freeze or unfreeze wallet'),('wallet.view.own','wallet','view.own','Own personal wallet'),('fleet.wallet.view','wallet','fleet.view','Assigned fleet wallet');
INSERT INTO public.role_permissions(role_id,permission_id) SELECT r.id,p.id FROM public.roles r CROSS JOIN public.permissions p WHERE (r.role_code='root_admin' AND p.permission_code IN ('wallet.view','wallet.create','wallet.status.update','fleet.wallet.view')) OR (r.role_code IN ('individual_driver','fleet_driver') AND p.permission_code='wallet.view.own') OR (r.role_code='fleet_manager' AND p.permission_code='fleet.wallet.view');
COMMIT;
