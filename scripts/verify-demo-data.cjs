const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { Client } = require('pg');
const directory=resolve(__dirname,'../tmp/supabase');
const manifest=JSON.parse(readFileSync(resolve(directory,'demo-network-manifest.json'),'utf8'));
const credentials=JSON.parse(readFileSync(resolve(directory,'demo-credentials.json'),'utf8'));
process.loadEnvFile(resolve(directory,'demo-runtime.env'));
if(manifest.project!==process.env.SUPABASE_PROJECT_REF)throw new Error('Unexpected demo environment');
const db=new Client({host:process.env.DB_HOST,port:6543,database:'postgres',user:process.env.DB_USER,password:process.env.DB_PASSWORD,ssl:{ca:Buffer.from(process.env.DB_SSL_CA_BASE64,'base64').toString(),rejectUnauthorized:true}});
const base='https://dgcharge-demo.vercel.app/api/v1';
let token;
async function api(path,method='GET',body){const response=await fetch(`${base}${path}`,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await response.json();if(!response.ok||!data.success)throw new Error(`${path}: ${response.status}`);return data.data;}
async function main(){
 try{
  await db.connect();
  const s=await db.query(`SELECT
   (SELECT count(*)::int FROM stations WHERE station_code LIKE 'DEMO-%' AND deleted_at IS NULL) AS stations,
   (SELECT count(*)::int FROM chargers WHERE charger_code LIKE 'DEMO-%' AND deleted_at IS NULL) AS chargers,
   (SELECT count(*)::int FROM connectors c JOIN chargers ch ON ch.id=c.charger_id WHERE ch.charger_code LIKE 'DEMO-%') AS connectors,
   (SELECT count(*)::int FROM fleets WHERE fleet_code LIKE 'DEMO-%' AND deleted_at IS NULL) AS fleets,
   (SELECT count(*)::int FROM drivers d JOIN users u ON u.id=d.user_id WHERE u.phone LIKE '+9590000%' AND d.id=ANY($1::uuid[])) AS drivers,
   (SELECT count(*)::int FROM vehicles WHERE plate_number LIKE 'DEMO-%' AND deleted_at IS NULL) AS vehicles,
   (SELECT count(*)::int FROM wallets WHERE owner_driver_id=ANY($1::uuid[]) OR owner_fleet_id=ANY($2::uuid[])) AS wallets,
   (SELECT count(*)::int FROM wallet_transactions WHERE idempotency_key LIKE 'demo-%') AS wallet_transactions,
   (SELECT count(*)::int FROM charging_sessions WHERE session_reference LIKE 'DEMO-CHG-%') AS charging_sessions`,[manifest.drivers.map(d=>d.id),manifest.fleets.map(f=>f.id)]);
  console.log(JSON.stringify(s.rows[0],null,2));
  const login=await api('/auth/login','POST',{email:'demo-admin@dgcharge.example',password:credentials.demoPassword});token=login.access_token;
  if(login.user.id!==credentials.adminId)throw new Error('Unexpected demo actor');
  for(const path of ['/stations?search=DEMO&limit=100','/chargers?search=DEMO&limit=100','/fleets?search=DEMO&limit=100','/drivers/individual?limit=100','/vehicles?search=DEMO&limit=100']){
   const row=await api(path);console.log(`${path.split('?')[0]}: ${row.items?.length??row.length} visible rows`);
  }
  for(const fleet of manifest.fleets){
   const rows=await api(`/fleets/${fleet.id}/drivers?limit=100`);console.log(`${fleet.code}: ${rows.items.length} visible drivers`);
   if(fleet.walletId){const account=await api(`/fleets/${fleet.id}/wallet`);const transactions=await api(`/wallets/${fleet.walletId}/transactions?limit=100`);console.log(`${fleet.code}: ${account.total_balance} MMK, ${transactions.length} ledger records`);}
  }
  const wallet=manifest.drivers.at(-1).walletId;
  const info=await api(`/wallets/${wallet}`);const ledger=await api(`/wallets/${wallet}/transactions?limit=100`);console.log(`Sample personal wallet: ${info.total_balance} MMK, ${ledger.length} ledger records`);
 }finally{if(token)await api('/auth/logout','POST').catch(()=>{});await db.end().catch(()=>{});}
}
main().catch(error=>{console.error('Demo verification failed:',error.code||error.message);process.exitCode=1;});
