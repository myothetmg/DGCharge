// Seed the existing DGCharge demo through authenticated application endpoints.
const { readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { Client } = require('pg');

const directory = resolve(__dirname, '../tmp/supabase');
const credentials = JSON.parse(readFileSync(resolve(directory, 'demo-credentials.json'), 'utf8'));
process.loadEnvFile(resolve(directory, 'demo-runtime.env'));
const origin = 'https://dgcharge-demo.vercel.app';
const base = `${origin}/api/v1`;
const db = new Client({ host: process.env.DB_HOST, port: 6543, database: 'postgres',
  user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  ssl: { ca: Buffer.from(process.env.DB_SSL_CA_BASE64, 'base64').toString(), rejectUnauthorized: true } });
let token;

const partners = [
  { partner_code: 'DEMO-P01', partner_name: 'Ayeyar Mobility Services (Demo)', contact_person: 'Demo Partner Team', email: 'ayeyar-mobility@dgcharge.example', address: 'Yangon Region', notes: 'Fictional presentation partner' },
  { partner_code: 'DEMO-P02', partner_name: 'Golden Route Retail (Demo)', contact_person: 'Demo Partner Team', email: 'golden-route@dgcharge.example', address: 'Mandalay Region', notes: 'Fictional presentation partner' }
];
const stations = [
  { code:'DEMO-YGN-01', name:'Yangon Downtown EV Hub', city:'Kyauktada', region:'Yangon', address:'Demo hub near downtown Yangon', lat:16.7754, lon:96.1598, status:'active', price:'650', chargers:[120,22] },
  { code:'DEMO-YGN-02', name:'Inya Lake Mobility Centre', city:'Kamayut', region:'Yangon', address:'Demo mobility centre near Inya Lake', lat:16.8296, lon:96.1365, status:'active', price:'600', chargers:[60,22] },
  { code:'DEMO-YGN-03', name:'Dagon Seikkan Logistics Hub', city:'Dagon Seikkan', region:'Yangon', address:'Fictional freight depot, Dagon Seikkan', lat:16.8576, lon:96.2610, status:'active', partner:0, price:'650', chargers:[180,120] },
  { code:'DEMO-MDY-01', name:'Mandalay Central Charging Plaza', city:'Chanayethazan', region:'Mandalay', address:'Fictional central charging plaza', lat:21.9750, lon:96.0891, status:'active', partner:1, price:'600', chargers:[120,60] },
  { code:'DEMO-NPT-01', name:'Nay Pyi Taw Expressway Hub', city:'Zabuthiri', region:'Nay Pyi Taw', address:'Demo expressway charging stop', lat:19.7390, lon:96.1160, status:'active', price:'700', chargers:[180,120] },
  { code:'DEMO-BGO-01', name:'Bago Gateway Charging Stop', city:'Bago', region:'Bago', address:'Fictional gateway charging stop', lat:17.3361, lon:96.4797, status:'inactive', price:'600', chargers:[60,22] }
];
const fleets = [
  { code:'DEMO-F01', name:'GreenWay City Logistics', city:'Yangon', note:'Last-mile delivery and parcel distribution', drivers:['Aung Min Htet','Thiri Wint','Kyaw Zaw Lin'], cars:[['BYD','T3'],['BYD','T3'],['Maxus','eDeliver 3']] },
  { code:'DEMO-F02', name:'Mingalar Electric Taxi', city:'Mandalay', note:'Electric ride-hailing and airport transfers', drivers:['Nay Lin Oo','May Thandar','Htet Aung'], cars:[['BYD','Dolphin'],['MG','4 EV'],['BYD','Atto 3']] },
  { code:'DEMO-F03', name:'Golden Route Corporate Mobility', city:'Nay Pyi Taw', note:'Corporate shuttle and staff transport', drivers:['Saw Thant Zin','Su Mon Aye','Kaung Myat'], cars:[['Hyundai','IONIQ 5'],['BYD','Atto 3'],['Nissan','Leaf']] }
];
const individualDrivers = [
  ['Myo Thant Aung','BYD','Dolphin'], ['Ei Mon Hlaing','MG','ZS EV'], ['Min Khant Ko','Nissan','Leaf']
];

async function api(path, method = 'GET', body) {
  const response = await fetch(`${base}${path}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type':'application/json' }, ...(body ? { body:JSON.stringify(body) } : {}) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success !== true) throw new Error(`${method} ${path}: HTTP ${response.status} ${data.error?.message || ''}`);
  return data.data;
}

async function one(sql, params) { return (await db.query(sql, params)).rows[0]; }
async function ensure(sql, params, path, body) {
  const found = await one(sql, params);
  return found || await api(path, 'POST', body);
}

async function main() {
  if (process.env.SUPABASE_PROJECT_REF !== 'yjcweccxqyoqetwwztdv' || credentials.project !== process.env.SUPABASE_PROJECT_REF) throw new Error('Demo target mismatch');
  await db.connect();
  const manifest = { project: credentials.project, stations:[], chargers:[], fleets:[], drivers:[], vehicles:[], tariffs:[] };
  try {
    const identity = await one("SELECT current_database()='postgres' AND session_user='dgcharge_app' AND current_user=session_user AS ok", []);
    if (!identity?.ok) throw new Error('Unexpected database identity');
    const login = await api('/auth/login','POST',{email:'demo-admin@dgcharge.example',password:credentials.demoPassword});
    token = login.access_token;
    if (login.user.id !== credentials.adminId || !login.user.roles.includes('root_admin')) throw new Error('Unexpected demo account');
    const actor = login.user.id;
    const partnerIds=[];
    for (const body of partners) {
      const row=await ensure('SELECT id,status FROM station_partners WHERE partner_code=$1',[body.partner_code],'/partners',body);
      if (row.status !== 'active') await api(`/partners/${row.id}/status`,'PATCH',{status:'active'});
      partnerIds.push(row.id);
    }
    const tariffIds={};
    const signedTariffs=(await one("SELECT to_regclass('public.charger_tariffs') IS NOT NULL AS installed",[])).installed;
    for (const price of ['600','650','700']) {
      const code=`DEMO-T${price}`;
      const row=await ensure('SELECT id,status FROM tariffs WHERE tariff_code=$1',[code],'/tariffs',{tariff_code:code,tariff_name:`Demo standard charging ${price} MMK/kWh`,price_per_kwh:signedTariffs?Number(price):price,...(signedTariffs?{description:null,confirm:true}:{})});
      const saved=await api(`/tariffs/${row.id}`);
      if (saved.status !== 'active') await api(`/tariffs/${row.id}/status`,'PATCH',{status:'active',...(signedTariffs?{expected_revision:saved.revision,confirm:true}:{})});
      tariffIds[price]=row.id;
      manifest.tariffs.push({id:row.id,price:Number(price),code});
    }
    for (const station of stations) {
      const body={station_code:station.code,station_name:station.name,ownership_type:station.partner===undefined?'dg_owned':'partner_owned',partner_id:station.partner===undefined?null:partnerIds[station.partner],latitude:station.lat,longitude:station.lon,address_line:station.address,city:station.city,region:station.region,postal_code:null};
      const row=await ensure('SELECT id,status FROM stations WHERE station_code=$1',[station.code],'/stations',body);
      const saved=await api(`/stations/${row.id}`);
      if (saved.status!==station.status) await api(`/stations/${row.id}/status`,'PATCH',{status:station.status});
      if (!saved.description) await api(`/stations/${row.id}`,'PATCH',{description:'Fictional DGCharge presentation location; no live charging service.'});
      manifest.stations.push({id:row.id,code:station.code,tariffId:tariffIds[station.price],price:Number(station.price),status:station.status});
      for (const [i,power] of station.chargers.entries()) {
        const code=`${station.code}-C${i+1}`;
        const protocol=power===22||power===60?'1.6J':'2.0.1';
        const dc=power>22;
        const ports=dc?2:1;
        const evses=Array.from({length:ports},(_,index)=>({evse_number:index+1,connectors:[{connector_number:index+1,connector_type:dc?'CCS2':'Type 2',power_type:dc?'DC':'AC',max_power_kw:power,ocpp_connector_id:protocol==='1.6J'?index+1:null,evse_connector_number:1}]}));
        const ch=await ensure('SELECT id,manual_status FROM chargers WHERE charger_code=$1',[code],'/chargers/configure',{station_id:row.id,charger_code:code,charger_name:`${power} kW ${dc?'DC fast':'AC destination'} charger ${i+1}`,vendor:'DemoCharge',model:dc?`DC-${power}`:'AC-22',serial_number:`SIM-${code}`,installed_at:'2026-10-01',ocpp_version:protocol,max_power_kw:power,ocpp_identity:code,evses});
        const status=await api(`/chargers/${ch.id}/status`);
        const desired=station.status==='inactive'?'disabled':station.code==='DEMO-YGN-02'&&i===1?'maintenance':'enabled';
        if(status.manual_status!==desired) await api(`/chargers/${ch.id}/status`,'PATCH',{manual_status:desired,confirm:true,expected_updated_at:status.expected_updated_at});
        const connectors=await db.query('SELECT id,connector_number FROM connectors WHERE charger_id=$1 ORDER BY connector_number',[ch.id]);
        manifest.chargers.push({id:ch.id,code,stationId:row.id,manualStatus:desired,power,connectors:connectors.rows});
      }
      console.log(`Station seeded: ${station.code}, ${station.chargers.length} chargers`);
    }
    let driverNumber=0,vehicleNumber=0;
    async function seedDriver(name,fleetId,car) {
      driverNumber++;
      // Syntactically valid but deliberately placeholder phone numbers; no SMS is sent.
      const phone=`+9590000${String(driverNumber).padStart(4,'0')}`;
      const path=fleetId?`/fleets/${fleetId}/drivers`:'/drivers/individual';
      const found=await one('SELECT d.id,d.user_id,d.driver_status FROM drivers d JOIN users u ON u.id=d.user_id WHERE u.phone=$1',[phone]);
      const driver=found||await api(path,'POST',{phone,full_name:name});
      manifest.drivers.push({id:driver.id,userId:driver.user_id,phone,name,fleetId});
      // The demo identities are intentionally non-authenticating (no password or OTP verification).
      await db.query('BEGIN');
      try {
        const activated=await db.query("UPDATE users SET status='active',updated_at=now() WHERE id=$1 AND phone=$2 AND password_hash IS NULL AND phone_verified_at IS NULL AND status='inactive'",[driver.user_id,phone]);
        await db.query("UPDATE drivers SET driver_status='active',updated_at=now() WHERE id=$1 AND user_id=$2 AND driver_status='inactive'",[driver.id,driver.user_id]);
        if(activated.rowCount) await db.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,new_values) VALUES($1,'demo.driver.activate','drivers',$2,$3)",[actor,driver.id,JSON.stringify({synthetic:true,driver_status:'active',login_enabled:false})]);
        await db.query('COMMIT');
      }catch(error){await db.query('ROLLBACK');throw error;}
      const wallet=await ensure("SELECT id FROM wallets WHERE owner_driver_id=$1 AND wallet_type='personal'",[driver.id],'/wallets',{wallet_type:'personal',owner_id:driver.id});
      manifest.drivers.at(-1).walletId=wallet.id||wallet.wallet_id;
      vehicleNumber++;
      const plate=`DEMO-YGN-${String(vehicleNumber).padStart(3,'0')}`;
      if (fleetId) {
        const vehicle=await ensure('SELECT id FROM vehicles WHERE plate_number=$1',[plate],`/fleets/${fleetId}/vehicles`,{plate_number:plate,brand:car[0],model:car[1]});
        const assignment=await one('SELECT id,driver_id FROM vehicle_driver_assignments WHERE vehicle_id=$1 AND is_active',[vehicle.id]);
        if(!assignment)await api(`/fleet-drivers/${driver.id}/vehicles`,'POST',{vehicle_id:vehicle.id});
        else if(assignment.driver_id!==driver.id)throw new Error('Unexpected demo vehicle assignment');
        manifest.vehicles.push({id:vehicle.id,plate,driverId:driver.id,fleetId,brand:car[0],model:car[1]});
      }else{
        manifest.vehicles.push({plate,driverId:driver.id,fleetId:null,brand:car[0],model:car[1]});
      }
    }
    for(const fleet of fleets){
      const row=await ensure('SELECT id FROM fleets WHERE fleet_code=$1',[fleet.code],'/fleets',{fleet_code:fleet.code,company_name:fleet.name,company_email:`${fleet.code.toLowerCase()}@dgcharge.example`,company_address:`${fleet.city}, fictional demo depot`,notes:fleet.note});
      manifest.fleets.push({id:row.id,code:fleet.code,name:fleet.name});
      for(const [i,name] of fleet.drivers.entries())await seedDriver(name,row.id,fleet.cars[i]);
      console.log(`Fleet seeded: ${fleet.code}, ${fleet.drivers.length} drivers and vehicles`);
    }
    for(const [name,brand,model] of individualDrivers)await seedDriver(name,null,[brand,model]);
    writeFileSync(resolve(directory,'demo-network-manifest.json'),JSON.stringify(manifest,null,2));
    console.log(`Network seed complete: ${manifest.stations.length} stations, ${manifest.chargers.length} chargers, ${manifest.fleets.length} fleets, ${manifest.drivers.length} drivers, ${manifest.vehicles.filter(v=>v.id).length} fleet vehicles`);
  } finally {
    if(token)await api('/auth/logout','POST').catch(()=>{});
    await db.end().catch(()=>{});
  }
}
main().catch(error=>{console.error('Demo network seed failed:',error.code||error.message);process.exitCode=1;});
