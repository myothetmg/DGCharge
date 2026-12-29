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
async function main(){
 await db.connect();
 try{
   const target=await db.query("SELECT current_database()='postgres' AND current_user='postgres' AND EXISTS(SELECT 1 FROM public.users WHERE email='demo-admin@dgcharge.example') AS ok");
   if(!target.rows[0]?.ok)throw new Error('Expected the existing DGCharge demo project');
   await db.query(readFileSync(resolve(__dirname,'../database/migrations/006_operational_permissions.sql'),'utf8'));
   const result=await db.query(`SELECT
     (SELECT p.proowner='dgcharge_wallet_owner'::regrole AND position('root_admin' IN p.prosrc)=0
      AND position('account_type' IN p.prosrc)>0 AND position('user_permission_overrides' IN p.prosrc)>0
      AND NOT has_function_privilege('dgcharge_app',p.oid,'EXECUTE')
      FROM pg_proc p WHERE p.oid=to_regprocedure('public.dg_wallet_authorize(uuid,uuid,bigint,text,text,text)')) AS wallet_ok,
     (SELECT p.proowner='postgres'::regrole AND position('r.role_code=p_role' IN p.prosrc)=0
      AND position('user_permission_overrides' IN p.prosrc)>0 AND position('user_station_assignments' IN p.prosrc)>0
      AND has_function_privilege('dgcharge_payment_owner',p.oid,'EXECUTE')
      AND NOT has_function_privilege('dgcharge_app',p.oid,'EXECUTE')
      FROM pg_proc p WHERE p.oid=to_regprocedure('public.dg_cash_actor(uuid,text,text,uuid)')) AS cash_ok`);
   if(!result.rows[0]?.wallet_ok||!result.rows[0]?.cash_ok)throw new Error('Operational authorization migration verification failed');
   console.log('Operational permission migration verified for signed wallets and cash authorization.');
 }catch(error){await db.query('ROLLBACK').catch(()=>{});throw error;}
 finally{await db.end().catch(()=>{});}
}
main().catch(error=>{console.error('Operational permission migration failed:',error.code||error.message);process.exitCode=1;});
