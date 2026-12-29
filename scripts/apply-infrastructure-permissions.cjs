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
const signatures=['hardware','metadata','status'].map(action=>
 `public.dg_charger_${action}_signed(uuid,uuid,bigint,text,uuid,uuid,jsonb)`);

async function main(){
 await db.connect();
 try{
   const target=await db.query("SELECT current_database()='postgres' AND current_user='postgres' AND EXISTS(SELECT 1 FROM public.users WHERE email='demo-admin@dgcharge.example') AS ok");
   if(!target.rows[0]?.ok)throw new Error('Expected the existing DGCharge demo project');
   await db.query(readFileSync(resolve(__dirname,'../database/migrations/005_infrastructure_permissions.sql'),'utf8'));
   for(const signature of signatures){
     const verify=await db.query(`SELECT p.prosecdef AND p.proowner='dgcharge_inventory_owner'::regrole
       AND has_function_privilege('dgcharge_app',p.oid,'EXECUTE') AND NOT has_function_privilege('dgcharge_auth_login',p.oid,'EXECUTE')
       AND position('Root administrator required' IN p.prosrc)=0 AND position('root_admin' IN p.prosrc)=0
       AND position('charger.update' IN p.prosrc)>0 AND position('user_permission_overrides' IN p.prosrc)>0 AS ok
       FROM pg_proc p WHERE p.oid=to_regprocedure($1)`,[signature]);
     if(!verify.rows[0]?.ok)throw new Error(`Signed charger authorization verification failed: ${signature}`);
   }
   console.log('Infrastructure permission migration verified for all three signed charger functions.');
 }catch(error){await db.query('ROLLBACK').catch(()=>{});throw error;}
 finally{await db.end().catch(()=>{});}
}
main().catch(error=>{console.error('Infrastructure permission migration failed:',error.code||error.message);process.exitCode=1;});
