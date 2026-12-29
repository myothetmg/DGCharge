BEGIN;

-- Remove the independent root-role requirement from charger commands. The
-- signed session, effective action permissions and permission overrides remain
-- enforced in each existing function.
DO $migration$
DECLARE
    function_name text;
    function_oid regprocedure;
    definition text;
    updated_definition text;
    root_guard constant text := $guard$    IF NOT EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r
            ON r.id = ur.role_id
        WHERE ur.user_id = a
          AND ur.account_type = 'application_user'
          AND r.role_code = 'root_admin'
          AND r.status = 'active'
          AND (
              ur.expires_at IS NULL
              OR ur.expires_at > clock_timestamp()
          )
    ) THEN
        RAISE EXCEPTION 'Root administrator required'
            USING ERRCODE = '42501';
    END IF;
$guard$;
BEGIN
    FOREACH function_name IN ARRAY ARRAY[
        'dg_charger_hardware_signed',
        'dg_charger_metadata_signed',
        'dg_charger_status_signed'
    ] LOOP
        function_oid := to_regprocedure(format('public.%I(uuid,uuid,bigint,text,uuid,uuid,jsonb)', function_name));
        IF function_oid IS NULL THEN
            RAISE EXCEPTION 'Missing signed charger function %', function_name;
        END IF;
        definition := pg_get_functiondef(function_oid);
        IF position('Invalid account session' IN definition) = 0
           OR position('charger.update' IN definition) = 0
           OR position('user_permission_overrides' IN definition) = 0 THEN
            RAISE EXCEPTION 'Expected authorization checks missing from %', function_name;
        END IF;
        updated_definition := replace(definition, root_guard, '');
        IF position('root_admin' IN updated_definition) > 0
           OR position('Root administrator required' IN updated_definition) > 0 THEN
            RAISE EXCEPTION 'Unexpected root role guard in %', function_name;
        END IF;
        IF updated_definition <> definition THEN
            EXECUTE updated_definition;
        END IF;
    END LOOP;
END;
$migration$;

COMMIT;
