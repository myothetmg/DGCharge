// Privileged, demo-only historical fixture. No gateway, cash collection, or simulator is invoked.
const { readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { createHash, createHmac } = require('node:crypto');
const { Client } = require('pg');

const directory = resolve(__dirname,'../tmp/supabase');
const credentials = JSON.parse(readFileSync(resolve(directory,'demo-credentials.json'),'utf8'));
const manifest = JSON.parse(readFileSync(resolve(directory,'demo-network-manifest.json'),'utf8'));
const project = 'yjcweccxqyoqetwwztdv';
const adminPassword = process.env.DGCHARGE_SUPABASE_ADMIN_PASSWORD;
delete process.env.DGCHARGE_SUPABASE_ADMIN_PASSWORD;
if (!adminPassword || credentials.project !== project || manifest.project !== project) throw new Error('Expected the dedicated DGCharge demo target');
const ca=readFileSync(resolve(directory,'supabase-ca.crt'),'utf8');
const db = new Client({host:'aws-1-eu-west-1.pooler.supabase.com',port:5432,database:'postgres',user:`postgres.${project}`,password:adminPassword,ssl:{ca,rejectUnauthorized:true},connectionTimeoutMillis:15000});
const base='https://dgcharge-demo.vercel.app/api/v1';
let token;

// Stable IDs make each fixture row safe to retry after an interrupted run.
function stableId(key) {
  const bytes=createHash('sha256').update(`dgcharge-demo-fixture-v1:${key}`).digest().subarray(0,16);
  bytes[6]=(bytes[6]&15)|80;bytes[8]=(bytes[8]&63)|128;
  const hex=bytes.toString('hex');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
async function one(sql,params=[]) {return (await db.query(sql,params)).rows[0];}
async function api(path,method='GET',body){
  const response=await fetch(`${base}${path}`,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const result=await response.json();if(!response.ok||!result.success)throw new Error(`${path} returned HTTP ${response.status}`);return result.data;
}
async function postLedger(wallet,direction,amount,type,reference,key,actor){
  // The payment owner is the existing authorized caller. The ledger procedure
  // constructs immutable transactions, updates balances, and writes the protected audit entry.
  await db.query('SET LOCAL ROLE dgcharge_payment_owner');
  const posted=await one('SELECT public.dg_post_wallet_rc2($1,$2,$3,$4,$5,$6,$7) AS result',[wallet,direction,amount,type,reference,key,actor]);
  await db.query('RESET ROLE');
  if(!posted?.result?.transaction_id)throw new Error('Ledger posting did not return a transaction');
}
async function recordPayment({id,code,type,payerUserId,payerFleetId,sessionId,amount,method,when,actor}){
  await db.query(`INSERT INTO public.payments(id,payment_reference,payment_type,payer_user_id,payer_fleet_id,session_id,amount,currency_code,payment_method_id,status,idempotency_key,created_at,updated_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,'MMK',$8,'settled',$9,$10,$10) ON CONFLICT(id) DO NOTHING`,[id,code,type,payerUserId,payerFleetId,sessionId,amount,method,`demo-fixture:${code}`,when]);
  const saved=await one('SELECT payment_reference,amount,status,payment_method_id FROM payments WHERE id=$1',[id]);
  if(saved?.payment_reference!==code||Number(saved.amount)!==amount||saved.status!=='settled'||saved.payment_method_id!==method)throw new Error('Payment fixture mismatch');
  await db.query("INSERT INTO payment_status_history(id,payment_id,old_status,new_status,changed_by,reason,changed_at) VALUES($1,$2,NULL,'settled',$3,'Synthetic presentation history; no real funds transferred',$4) ON CONFLICT(id) DO NOTHING",[stableId(`history:${code}`),id,actor,when]);
}
async function finance(){
  const login=await api('/auth/login','POST',{email:'demo-admin@dgcharge.example',password:credentials.demoPassword});
  token=login.access_token;
  const actor=login.user.id;
  const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString());
  if(actor!==credentials.adminId||!login.user.roles.includes('root_admin'))throw new Error('Demo root identity mismatch');
  await db.connect();
  await db.query('BEGIN');
  try{
    const guard=await one("SELECT current_database()='postgres' AND current_user='postgres' AND EXISTS(SELECT 1 FROM users WHERE id=$1 AND email='demo-admin@dgcharge.example') AS ok",[actor]);
    if(!guard?.ok)throw new Error('Unexpected database or account');
    await db.query('SELECT pg_advisory_xact_lock(84320320)');
    const connectorOnly=(await one("SELECT to_regclass('public.charger_tariffs') IS NOT NULL AS installed")).installed;
    // Confirm the previously seeded records rather than relying on unvalidated IDs.
    for(const station of manifest.stations){
      const row=await one('SELECT station_code FROM stations WHERE id=$1',[station.id]);
      if(row?.station_code!==station.code||!station.code.startsWith('DEMO-'))throw new Error('Station fixture mismatch');
      if(connectorOnly){
        for(const charger of manifest.chargers.filter(c=>c.stationId===station.id)){
          for(const connector of charger.connectors){
            const verified=await one('SELECT id FROM connectors WHERE id=$1 AND charger_id=$2',[connector.id,charger.id]);
            if(!verified)throw new Error('Connector fixture mismatch');
            const current=await one('SELECT id,tariff_id FROM connector_tariffs WHERE connector_id=$1 AND effective_to IS NULL',[connector.id]);
            if(current&&current.tariff_id!==station.tariffId)throw new Error('Existing unrelated connector tariff assignment');
            const assignmentId=current?.id||stableId(`tariff:connector:${connector.id}`);
            if(!current)await db.query("INSERT INTO connector_tariffs(id,connector_id,tariff_id,effective_from,created_by) VALUES($1,$2,$3,now()-interval '30 days',$4)",[assignmentId,connector.id,station.tariffId,actor]);
            connector.tariffAssignmentId=assignmentId;
          }
        }
        continue;
      }
      const current=await one('SELECT id,tariff_id FROM station_tariffs WHERE station_id=$1 AND effective_to IS NULL',[station.id]);
      if(current&&current.tariff_id!==station.tariffId)throw new Error('Existing unrelated tariff assignment');
      const assignmentId=current?.id||stableId(`tariff:${station.code}`);
      if(!current)await db.query("INSERT INTO station_tariffs(id,station_id,tariff_id,effective_from,created_by) VALUES($1,$2,$3,now()-interval '30 days',$4)",[assignmentId,station.id,station.tariffId,actor]);
      station.tariffAssignmentId=assignmentId;
    }
    for(const fleet of manifest.fleets){
      const row=await one('SELECT id,fleet_code,status FROM fleets WHERE id=$1',[fleet.id]);
      if(row?.fleet_code!==fleet.code||!fleet.code.startsWith('DEMO-'))throw new Error('Fleet fixture mismatch');
      if(row.status==='inactive'){
        await db.query("UPDATE fleets SET status='active',updated_at=now(),updated_by=$2 WHERE id=$1 AND fleet_code=$3",[fleet.id,actor,fleet.code]);
        await db.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,new_values) VALUES($1,'demo.fleet.activate','fleets',$2,$3)",[actor,fleet.id,JSON.stringify({synthetic:true,status:'active'})]);
      }
      let wallet=await one("SELECT id FROM wallets WHERE owner_fleet_id=$1 AND wallet_type='fleet'",[fleet.id]);
      if(!wallet){
        const expiry=Math.floor(Date.now()/1000)+30;
        const message=`wallet.create|${actor}|${claims.sid}|${expiry}|fleet|${fleet.id}`;
        const signature=createHmac('sha256',Buffer.from(credentials.signingKey,'hex')).update(message).digest('hex');
        wallet=await one("SELECT public.dg_wallet_create_signed($1,$2,$3,$4,'fleet',$5) AS id",[actor,claims.sid,expiry,signature,fleet.id]);
      }
      fleet.walletId=wallet.id;
    }
    for(const driver of manifest.drivers){
      const row=await one('SELECT d.id, u.phone FROM drivers d JOIN users u ON u.id=d.user_id WHERE d.id=$1 AND u.id=$2',[driver.id,driver.userId]);
      if(row?.phone!==driver.phone||!driver.phone.startsWith('+9590000'))throw new Error('Driver fixture mismatch');
      const wallet=await one('SELECT id FROM wallets WHERE id=$1 AND owner_driver_id=$2',[driver.walletId,driver.id]);
      if(!wallet)throw new Error('Personal wallet fixture mismatch');
      // Set the fictional registration and membership dates before the simulated trips.
      await db.query("UPDATE drivers SET registered_at=LEAST(registered_at,now()-interval '30 days') WHERE id=$1 AND user_id=$2",[driver.id,driver.userId]);
      if(driver.fleetId)await db.query("UPDATE fleet_driver_memberships SET effective_from=LEAST(effective_from,now()-interval '30 days') WHERE driver_id=$1 AND fleet_id=$2 AND membership_status='active' AND effective_to IS NULL",[driver.id,driver.fleetId]);
    }
    for(const vehicle of manifest.vehicles){
      if(!vehicle.plate.startsWith('DEMO-'))throw new Error('Vehicle fixture mismatch');
      let row=await one('SELECT id,owner_fleet_id,owner_driver_id FROM vehicles WHERE plate_number=$1',[vehicle.plate]);
      if(!row&&!vehicle.fleetId){
        const id=stableId(`vehicle:${vehicle.plate}`);
        row=await one("INSERT INTO vehicles(id,plate_number,brand,model,owner_type,owner_driver_id,status,created_by,updated_by) VALUES($1,$2,$3,$4,'individual_driver',$5,'active',$6,$6) RETURNING id,owner_fleet_id,owner_driver_id",[id,vehicle.plate,vehicle.brand,vehicle.model,vehicle.driverId,actor]);
        await db.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,new_values) VALUES($1,'demo.vehicle.create','vehicles',$2,$3)",[actor,id,JSON.stringify({synthetic:true,plate_number:vehicle.plate})]);
      }
      if(!row||(vehicle.fleetId?row.owner_fleet_id!==vehicle.fleetId:row.owner_driver_id!==vehicle.driverId))throw new Error('Vehicle owner mismatch');
      vehicle.id=row.id;
      if(vehicle.fleetId)await db.query("UPDATE vehicle_driver_assignments SET effective_from=LEAST(effective_from,now()-interval '30 days') WHERE vehicle_id=$1 AND driver_id=$2 AND is_active AND effective_to IS NULL",[vehicle.id,vehicle.driverId]);
    }
    const method=stableId('payment-method');
    await db.query("INSERT INTO payment_methods(id,method_code,method_name,method_category,is_enabled,requires_online_verification,supported_for_topup,supported_for_charging) VALUES($1,'demo_fixture','Demo history (fictional)','wallet',false,false,true,true) ON CONFLICT(id) DO NOTHING",[method]);
    const savedMethod=await one('SELECT method_code,is_enabled FROM payment_methods WHERE id=$1',[method]);
    if(savedMethod?.method_code!=='demo_fixture'||savedMethod.is_enabled!==false)throw new Error('Demo payment method must remain disabled');
    const now = new Date();
    const atDaysAgo=(days,hour)=>{const when=new Date(now.getTime()-days*86400000);when.setUTCHours(hour,0,0,0);return when;};
    const financeWallets=[...manifest.drivers.map((d,i)=>({wallet:d.walletId,payerUserId:d.userId,payerFleetId:null,amount:100000+i*5000,code:`D${i+1}`})),...manifest.fleets.map((f,i)=>({wallet:f.walletId,payerUserId:null,payerFleetId:f.id,amount:600000+i*150000,code:`F${i+1}`}))];
    for(const item of financeWallets){
      const code=`DEMO-TOPUP-${item.code}`;const paymentId=stableId(code);
      await recordPayment({id:paymentId,code,type:'topup',payerUserId:item.payerUserId,payerFleetId:item.payerFleetId,sessionId:null,amount:item.amount,method,when:atDaysAgo(15,3),actor});
      await postLedger(item.wallet,'credit',item.amount,'topup',paymentId,`demo-topup-${item.code}-v1`,actor);
    }
    for(const [i,fleet] of manifest.fleets.entries()){
      const code=`DEMO-TOPUP-F${i+1}-SECOND`;const amount=200000+i*50000,paymentId=stableId(code);
      await recordPayment({id:paymentId,code,type:'topup',payerUserId:null,payerFleetId:fleet.id,sessionId:null,amount,method,when:atDaysAgo(14,5),actor});
      await postLedger(fleet.walletId,'credit',amount,'topup',paymentId,`demo-topup-fleet-second-${i+1}`,actor);
    }
    const successfulChargers=manifest.chargers.filter(c=>c.manualStatus==='enabled'&&c.power>22);
    let sessionCount=0;
    // A fleet vehicle receives one charging session; personal vehicles receive three.
    for(const vehicle of manifest.vehicles){
      const driver=manifest.drivers.find(d=>d.id===vehicle.driverId);
      const fleet=manifest.fleets.find(f=>f.id===vehicle.fleetId);
      for(let visit=0;visit<(fleet?1:3);visit++){
        const number=++sessionCount;
        const chosen=successfulChargers[(number-1)%successfulChargers.length];
        const station=manifest.stations.find(s=>s.id===chosen.stationId);
        const connector=chosen.connectors[(number-1)%chosen.connectors.length];
        const energy=14+(number*7)%26;
        const cost=energy*station.price;
        const start=atDaysAgo(12-(number%10),2+(number%8));
        const end=new Date(start.getTime()+(20+Math.ceil(energy/chosen.power*60*1.4))*60000);
        const sessionCode=`DEMO-CHG-${String(number).padStart(3,'0')}`;
        const sessionId=stableId(sessionCode),paymentId=stableId(`payment:${sessionCode}`),wallet=fleet?fleet.walletId:driver.walletId;
        const meterStart=1000+number*100;
        await db.query(`INSERT INTO charging_sessions(id,session_reference,driver_id,vehicle_id,station_id,charger_id,connector_id,started_by,start_type,session_status,target_type,target_energy_kwh,start_meter_kwh,end_meter_kwh,energy_consumed_kwh,estimated_cost,final_cost,currency_code,started_at,ended_at,created_at,updated_at)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,'app','completed','energy',$9,$10,$11,$9,$12,$12,'MMK',$13,$14,$13,$14) ON CONFLICT(id) DO NOTHING`,[sessionId,sessionCode,driver.id,vehicle.id,station.id,chosen.id,connector.id,driver.userId,energy,meterStart,meterStart+energy,cost,start,end]);
        const saved=await one('SELECT session_reference,driver_id,vehicle_id,final_cost FROM charging_sessions WHERE id=$1',[sessionId]);
        if(saved.session_reference!==sessionCode||saved.driver_id!==driver.id||saved.vehicle_id!==vehicle.id||Number(saved.final_cost)!==cost)throw new Error('Charging session fixture mismatch');
        await recordPayment({id:paymentId,code:`DEMO-PAY-${sessionCode}`,type:'charging',payerUserId:fleet?null:driver.userId,payerFleetId:fleet?.id||null,sessionId,amount:cost,method,when:end,actor});
        await db.query("INSERT INTO charging_payment_allocations(id,session_id,payment_id,wallet_id,payer_user_id,payer_fleet_id,payment_method_id,payer_type,amount_allocated,amount_captured,amount_released,allocation_status,is_emergency_self_payment,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,0,'captured',false,$10,$10) ON CONFLICT(id) DO NOTHING",[stableId(`allocation:${sessionCode}`),sessionId,paymentId,wallet,fleet?null:driver.userId,fleet?.id||null,method,fleet?'fleet':'driver',cost,end]);
        await db.query("INSERT INTO charging_session_payments(id,session_id,total_prepaid_amount,total_captured_amount,total_released_amount,payment_status,settled_at,created_at) VALUES($1,$2,$3,$3,0,'settled',$4,$4) ON CONFLICT(id) DO NOTHING",[stableId(`session-payment:${sessionCode}`),sessionId,cost,end]);
        const assignmentColumn=connectorOnly?'connector_tariff_id':'station_tariff_id';
        const assignmentId=connectorOnly?connector.tariffAssignmentId:station.tariffAssignmentId;
        await db.query(`INSERT INTO charging_session_tariffs(id,session_id,${assignmentColumn},tariff_name_snapshot,price_per_kwh,effective_at,created_at) VALUES($1,$2,$3,$4,$5,$6,$6) ON CONFLICT(id) DO NOTHING`,[stableId(`tariff-snapshot:${sessionCode}`),sessionId,assignmentId,`Demo charging ${station.price} MMK/kWh`,station.price,start]);
        await db.query("INSERT INTO charging_session_status_history(id,session_id,old_status,new_status,changed_by,source,reason,changed_at) VALUES($1,$2,NULL,'charging',$3,'demo','Fictional historical session',$4),($5,$2,'charging','completed',$3,'demo','Fictional historical completion',$6) ON CONFLICT(id) DO NOTHING",[stableId(`started:${sessionCode}`),sessionId,driver.userId,start,stableId(`completed:${sessionCode}`),end]);
        await postLedger(wallet,'debit',cost,'charging',sessionId,`demo-charge-${sessionCode}-v1`,actor);
      }
    }
    const walletIds=[...manifest.drivers.map(d=>d.walletId),...manifest.fleets.map(f=>f.walletId)];
    const reconciliation=await one(`SELECT count(*)::int AS wallets, count(*) FILTER (WHERE a.ledger_balance<>COALESCE(t.net,0) OR a.ledger_balance<>a.available_balance+a.held_balance OR a.last_posting_sequence<>COALESCE(t.sequence,0))::int AS mismatches
      FROM public.wallet_accounts a LEFT JOIN LATERAL(SELECT sum(CASE direction WHEN 'credit' THEN amount ELSE -amount END) AS net,max(posting_sequence) AS sequence FROM wallet_transactions WHERE wallet_account_id=a.id)t ON true WHERE a.wallet_id=ANY($1::uuid[])`,[walletIds]);
    if(reconciliation.wallets!==walletIds.length||reconciliation.mismatches!==0)throw new Error('Demo wallet reconciliation failed');
    const ledger=await one('SELECT count(*)::int AS transactions, sum(CASE direction WHEN $2 THEN amount ELSE 0 END)::text AS credits, sum(CASE direction WHEN $3 THEN amount ELSE 0 END)::text AS debits FROM wallet_transactions WHERE wallet_id=ANY($1::uuid[])',[walletIds,'credit','debit']);
    if(ledger.transactions!==financeWallets.length+manifest.fleets.length+sessionCount)throw new Error('Unexpected demo transaction count');
    await db.query('COMMIT');
    writeFileSync(resolve(directory,'demo-network-manifest.json'),JSON.stringify(manifest,null,2));
    console.log(`Seeded ${reconciliation.wallets} wallets, ${sessionCount} completed charging sessions, ${ledger.transactions} ledger transactions.`);
    console.log(`Credits ${ledger.credits} MMK; charging debits ${ledger.debits} MMK. All wallet accounts reconciled.`);
  }catch(error){await db.query('ROLLBACK').catch(()=>{});throw error;}
}

finance().catch(error=>{console.error('Demo finance seed failed:',error.code||error.message);process.exitCode=1;}).finally(async()=>{
  if(token)await api('/auth/logout','POST').catch(()=>{});
  await db.end().catch(()=>{});
});
