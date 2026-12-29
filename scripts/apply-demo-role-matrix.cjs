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
const signature='public.dg_role_permissions_replace_signed(uuid,uuid,bigint,text,uuid,uuid,jsonb)';

async function main(){
 await db.connect();
 try{
   const target=await db.query("SELECT current_database()='postgres' AND current_user='postgres' AND EXISTS(SELECT 1 FROM public.users WHERE email='demo-admin@dgcharge.example') AS ok");
   if(!target.rows[0]?.ok)throw new Error('Expected the existing DGCharge demo project');
   const installed=await db.query('SELECT to_regprocedure($1) IS NOT NULL AS installed',[signature]);
   if(!installed.rows[0]?.installed){
     await db.query(readFileSync(resolve(__dirname,'../database/migrations/004_role_permission_matrix.sql'),'utf8'));
   }
   const verify=await db.query(`SELECT p.prosecdef AND p.proowner='dgcharge_iam_owner'::regrole
      AND has_function_privilege('dgcharge_app',p.oid,'EXECUTE') AND NOT has_function_privilege('dgcharge_auth_login',p.oid,'EXECUTE') AS ok,
      (SELECT count(*)::int FROM public.role_permissions rp JOIN public.roles r ON r.id=rp.role_id JOIN public.permissions pe ON pe.id=rp.permission_id
       WHERE r.role_code='admin' AND pe.permission_code IN ('role.view','permission.view','permission.manage')) AS admin_permissions
      FROM pg_proc p WHERE p.oid=to_regprocedure($1)`,[signature]);
   if(!verify.rows[0]?.ok||verify.rows[0]?.admin_permissions!==3)throw new Error('Role permission migration verification failed');
   console.log('Role permission matrix migration verified. Root/admin grants and protected signed function are available.');
 }catch(error){await db.query('ROLLBACK').catch(()=>{});throw error;}
 finally{await db.end().catch(()=>{});}
}
main().catch(error=>{console.error('Role matrix migration failed:',error.code||error.message);process.exitCode=1;});
