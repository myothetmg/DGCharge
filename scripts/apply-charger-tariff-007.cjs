const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { Client } = require('pg');

const project='yjcweccxqyoqetwwztdv';
const directory=resolve(__dirname,'../tmp/supabase');
const password=process.env.DGCHARGE_SUPABASE_ADMIN_PASSWORD;
delete process.env.DGCHARGE_SUPABASE_ADMIN_PASSWORD;
if(!password)throw new Error('Supabase administrator password required');
const certificate=readFileSync(resolve(directory,'supabase-ca.crt'),'utf8');
const db=new Client({host:'aws-1-eu-west-1.pooler.supabase.com',port:5432,database:'postgres',user:`postgres.${project}`,password,ssl:{ca:certificate,rejectUnauthorized:true},connectionTimeoutMillis:15000});
const migration=resolve(__dirname,'../database/migrations/007_charger_credentials_and_tariffs.sql');
const preservedTables=['users','stations','chargers','ocpp_chargers','connectors','tariffs','station_tariffs','connector_tariffs','charging_session_tariffs','fleets','drivers','vehicles','wallets','wallet_transactions','payments'];
const countSql='SELECT '+preservedTables.map(table=>`(SELECT count(*)::int FROM public.${table}) AS ${table}`).join(',');
async function verify(){
 const result=await db.query(`SELECT
   to_regclass('public.charger_tariffs') IS NOT NULL AND to_regclass('public.ocpp_charger_credentials') IS NOT NULL AS tables_ok,
   (SELECT count(*)::int FROM public.permissions WHERE permission_code IN ('ocpp.identity.view','ocpp.identity.update','ocpp.credential.view','ocpp.credential.generate','ocpp.credential.rotate','ocpp.credential.revoke'))=6 AS permissions_ok,
   (SELECT count(*)::int FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('dg_ocpp_credential_signed','dg_tariff_signed','dg_tariff_direct_rate_signed') AND p.prosecdef AND p.proowner='dgcharge_inventory_owner'::regrole AND position('root_admin' IN p.prosrc)=0 AND has_function_privilege('dgcharge_app',p.oid,'EXECUTE') AND NOT has_function_privilege('dgcharge_auth_login',p.oid,'EXECUTE'))=3 AS signed_ok,
   NOT has_table_privilege('dgcharge_app','public.tariffs','INSERT') AND NOT has_column_privilege('dgcharge_app','public.ocpp_charger_credentials','password_hash','SELECT') AND NOT has_schema_privilege('dgcharge_inventory_owner','public','CREATE') AS acl_ok,
   to_regprocedure('public.dg_role_permissions_replace_signed(uuid,uuid,bigint,text,uuid,uuid,jsonb)') IS NOT NULL AND
   position('root_admin' IN pg_get_functiondef('public.dg_wallet_authorize(uuid,uuid,bigint,text,text,text)'::regprocedure))=0 AS prior_permissions_ok`);
 if(!Object.values(result.rows[0]).every(Boolean))throw new Error('Migration 007 verification failed');
}
async function main(){
 await db.connect();
 try{
   const target=await db.query("SELECT current_database()='postgres' AND current_user='postgres' AND EXISTS(SELECT 1 FROM public.users WHERE email='demo-admin@dgcharge.example') AS ok");
   if(!target.rows[0]?.ok)throw new Error('Expected the existing DGCharge demo project');
   const installed=await db.query("SELECT to_regclass('public.charger_tariffs') IS NOT NULL AS tariffs,to_regclass('public.ocpp_charger_credentials') IS NOT NULL AS credentials");
   if(installed.rows[0].tariffs!==installed.rows[0].credentials)throw new Error('Unexpected partial migration 007 state');
   if(!installed.rows[0].tariffs){
     // Run the migration statements and verify before committing. The migration
     // is also standalone SQL, so remove its outer transaction statements here.
     const sql=readFileSync(migration,'utf8').replace(/^BEGIN;$/m,'').replace(/^COMMIT;\s*$/m,'');
     await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
     const before=(await db.query(countSql)).rows[0];
     await db.query(sql);
     await verify();
     const after=(await db.query(countSql)).rows[0];
     if(preservedTables.some(table=>before[table]!==after[table]))throw new Error('Existing demo row counts changed');
     await db.query('COMMIT');
   }else await verify();
   console.log('Migration 007 verified. Existing demo table counts, signed operations, restricted credential access and prior permission migrations preserved.');
 }catch(error){await db.query('ROLLBACK').catch(()=>{});throw error;}
 finally{await db.end().catch(()=>{});}
}
main().catch(error=>{console.error('Migration 007 failed:',error.code||error.message);process.exitCode=1;});
