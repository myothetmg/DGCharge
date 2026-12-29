BEGIN;
-- Controlled codes already required by dg_cash_report and dg_cash_settle.
-- No role grants or overrides are implied by defining a permission.
INSERT INTO public.permissions(permission_code,module_code,action_code,description)
VALUES ('cash.report','cash','report','Report a cash top-up at an assigned station'),
       ('cash.verify','cash','verify','Verify a cash top-up at an authorized station')
ON CONFLICT (permission_code) DO NOTHING;
COMMIT;
