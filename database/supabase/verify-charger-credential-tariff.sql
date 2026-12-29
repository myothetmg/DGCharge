-- Isolated database verification. Fixtures and all mutations roll back.
BEGIN;
INSERT INTO dg_financial_private.signing_key(singleton,secret) VALUES(true,decode(repeat('ab',32),'hex'));
INSERT INTO public.users(id,username,email,password_hash,status,email_verified_at)
VALUES('99999999-0000-4000-8000-000000000071','merge-check','merge-check@dgcharge.example','test-hash','active',now());
SELECT public.dg_v3_attach_iam('99999999-0000-4000-8000-000000000071','application_user');
INSERT INTO public.user_roles(user_id,role_id,account_type)
SELECT '99999999-0000-4000-8000-000000000071',id,'application_user' FROM public.roles WHERE role_code='operator';
INSERT INTO public.user_permission_overrides(user_id,permission_id,effect,reason,account_type)
SELECT '99999999-0000-4000-8000-000000000071',id,'allow','Isolated migration test','application_user'
FROM public.permissions WHERE permission_code IN ('charger.view','tariff.view','tariff.create','tariff.update','tariff.delete') OR permission_code LIKE 'ocpp.%';
INSERT INTO public.stations(id,station_code,station_name,ownership_type,status,location,address_line,city,region)
VALUES('99999999-0000-4000-8000-000000000072','MERGE-CHECK','Test station','dg_owned','inactive',extensions.ST_SetSRID(extensions.ST_MakePoint(96,16),4326)::extensions.geography,'Test address','Yangon','Yangon');
INSERT INTO public.chargers(id,station_id,charger_code,charger_name,ocpp_version,max_power_kw,manual_status)
VALUES('99999999-0000-4000-8000-000000000073','99999999-0000-4000-8000-000000000072','MERGE-CHECK','Test charger','1.6J',22,'disabled');
INSERT INTO public.connectors(id,charger_id,connector_number,connector_type,power_type,max_power_kw,ocpp_connector_id)
VALUES('99999999-0000-4000-8000-000000000074','99999999-0000-4000-8000-000000000073',1,'Type 2','AC',22,1);
INSERT INTO public.ocpp_chargers(charger_id,identity,protocol_version_id,connection_status,registration_status)
SELECT '99999999-0000-4000-8000-000000000073','MERGE-CHECK',id,'disconnected','pending' FROM public.ocpp_protocol_versions WHERE protocol_code='1.6J';
GRANT dgcharge_auth_login, dgcharge_app TO postgres;
SET LOCAL ROLE dgcharge_auth_login;
SELECT public.dg_auth_issue_mode('99999999-0000-4000-8000-000000000071','test-hash',repeat('7',64),'staff') AS merge_sid \gset
RESET ROLE;
SELECT set_config('demo.verify.merge_sid', :'merge_sid', true);

CREATE FUNCTION pg_temp.merge_call(kind text,target uuid,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE a uuid:='99999999-0000-4000-8000-000000000071'; sid uuid:=current_setting('demo.verify.merge_sid')::uuid;
 expiry bigint:=floor(extract(epoch FROM clock_timestamp()))::bigint+25; nonce uuid:=gen_random_uuid(); message text; proof text;
BEGIN
 message:=kind||'|'||a||'|'||sid||'|'||expiry||'|'||nonce||'|'||target||'|'||encode(extensions.digest(convert_to(payload::text,'UTF8'),'sha256'),'hex');
 proof:=encode(extensions.hmac(convert_to(message,'UTF8'),decode(repeat('ab',32),'hex'),'sha256'),'hex');
 CASE kind
  WHEN 'inventory:ocpp.credential' THEN RETURN public.dg_ocpp_credential_signed(a,sid,expiry,proof,nonce,target,payload);
  WHEN 'inventory:tariff.operation' THEN RETURN public.dg_tariff_signed(a,sid,expiry,proof,nonce,target,payload);
  WHEN 'inventory:tariff.direct_rate' THEN RETURN public.dg_tariff_direct_rate_signed(a,sid,expiry,proof,nonce,target,payload);
 END CASE;
END $$;
GRANT EXECUTE ON FUNCTION pg_temp.merge_call(text,uuid,jsonb) TO dgcharge_app;
SET LOCAL ROLE dgcharge_app;
DO $$
DECLARE charger uuid:='99999999-0000-4000-8000-000000000073'; connector uuid:='99999999-0000-4000-8000-000000000074';
 tariff uuid:='99999999-0000-4000-8000-000000000075'; o jsonb; rate jsonb;
 fixture_hash text:='$argon2id$v=19$m=65536,t=3,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
BEGIN
 o:=pg_temp.merge_call('inventory:ocpp.credential',charger,'{"operation":"view"}');
 IF o->>'device_type'<>'unclassified' THEN RAISE EXCEPTION 'Unexpected initial OCPP device type'; END IF;
 o:=pg_temp.merge_call('inventory:ocpp.credential',charger,jsonb_build_object('operation','classify','device_type','simulator','expected_revision',o->>'revision'));
 IF o->>'device_type'<>'simulator' THEN RAISE EXCEPTION 'Classification failed'; END IF;
 o:=pg_temp.merge_call('inventory:ocpp.credential',charger,jsonb_build_object('operation','generate','password_hash',fixture_hash,'expected_revision',o->>'revision'));
 IF o->>'active_version'<>'1' OR o ? 'password_hash' THEN RAISE EXCEPTION 'Credential generation failed'; END IF;
 o:=pg_temp.merge_call('inventory:ocpp.credential',charger,jsonb_build_object('operation','rotate','password_hash',fixture_hash,'expected_revision',o->>'revision'));
 IF o->>'active_version'<>'2' THEN RAISE EXCEPTION 'Credential rotation failed'; END IF;
 o:=pg_temp.merge_call('inventory:ocpp.credential',charger,jsonb_build_object('operation','revoke','expected_revision',o->>'revision'));
 IF (o->>'active_credential')::boolean THEN RAISE EXCEPTION 'Credential revocation failed'; END IF;
 rate:=pg_temp.merge_call('inventory:tariff.operation',tariff,'{"operation":"create","scope":"master","tariff_code":"MERGE-TARIFF","tariff_name":"Merge tariff","price_per_kwh":650,"description":"Test"}');
 IF rate->>'id'<>tariff::text THEN RAISE EXCEPTION 'Tariff creation failed'; END IF;
 rate:=pg_temp.merge_call('inventory:tariff.operation',connector,'{"operation":"view","scope":"connector"}');
 rate:=pg_temp.merge_call('inventory:tariff.operation',connector,jsonb_build_object('operation','assign','scope','connector','tariff_id',tariff,'expected_revision',rate->>'revision'));
 IF NOT EXISTS (SELECT 1 FROM public.dg_resolve_effective_tariff(connector,clock_timestamp()) r WHERE r.tariff_id=tariff AND r.price_per_kwh=650) THEN RAISE EXCEPTION 'Tariff resolution failed'; END IF;
 rate:=pg_temp.merge_call('inventory:tariff.operation',connector,'{"operation":"view","scope":"connector"}');
 rate:=pg_temp.merge_call('inventory:tariff.direct_rate',gen_random_uuid(),jsonb_build_object('scope','connector','price_per_kwh',700,'confirm',true,'items',jsonb_build_array(jsonb_build_object('resource_id',connector,'expected_revision',rate->>'revision'))));
 IF (rate->>'changed')::int<>1 OR NOT EXISTS (SELECT 1 FROM public.dg_resolve_effective_tariff(connector,clock_timestamp()) r WHERE r.price_per_kwh=700) THEN RAISE EXCEPTION 'Direct rate update failed'; END IF;
 IF has_table_privilege('dgcharge_app','public.tariffs','INSERT') OR has_column_privilege('dgcharge_app','public.ocpp_charger_credentials','password_hash','SELECT') THEN RAISE EXCEPTION 'Unexpected runtime write or credential access'; END IF;
END $$;
RESET ROLE;
UPDATE public.user_permission_overrides o SET effect='deny' FROM public.permissions p WHERE o.permission_id=p.id AND p.permission_code IN ('ocpp.credential.view','tariff.view') AND o.user_id='99999999-0000-4000-8000-000000000071';
SET LOCAL ROLE dgcharge_app;
DO $$ BEGIN
 BEGIN
  PERFORM pg_temp.merge_call('inventory:ocpp.credential','99999999-0000-4000-8000-000000000073','{"operation":"view"}');
  RAISE EXCEPTION 'Credential deny override ignored';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM pg_temp.merge_call('inventory:tariff.operation','99999999-0000-4000-8000-000000000075','{"operation":"view","scope":"master"}');
  RAISE EXCEPTION 'Tariff deny override ignored';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT 'Migration 007 integration: Operator signed credential lifecycle, tariff creation, assignment, resolution, direct rate and deny overrides passed';
ROLLBACK;
