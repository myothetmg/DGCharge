const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHmac}=require('node:crypto');
const {InventoryService}=require('../dist/modules/inventory/inventory');
const {SignedTariffService}=require('../dist/modules/tariffs/tariffs');
const actor='34179753-2827-4ca9-82a8-62be5e960ccb';
const sid='34179753-2827-4ca9-82a8-62be5e960ccc';
const target='34179753-2827-4ca9-82a8-62be5e960ccd';
const key='aa'.repeat(32),revision='bb'.repeat(32),hash='cc'.repeat(32),expiry='2000000000';
const request=permissions=>({identity:{id:actor,sid,account_type:'application_user',roles:['operator'],permissions}});
function database(kind,result){
 const calls=[];
 const db={transaction:work=>work({query:async(sql,args)=>{
  calls.push({sql,args});
  if(sql.includes('extensions.digest'))return {rows:[{hash,expiry,exp:expiry,payload_hash:hash}]};
  assert.match(sql,kind==='tariff'?/dg_tariff_signed/:/dg_ocpp_credential_signed/);
  const [a,s,e,proof,nonce,id,payload]=args;
  assert.equal(a,actor);assert.equal(s,sid);assert.equal(id,target);
  assert.equal(proof,createHmac('sha256',Buffer.from(key,'hex')).update([kind==='tariff'?'inventory:tariff.operation':'inventory:ocpp.credential',a,s,e,nonce,id,hash].join('|')).digest('hex'));
  assert.equal(JSON.parse(payload).operation,'view');
  return {rows:[{result}]};
 }})};
 return {db,calls};
}
test('permitted non-root Operator signs tariff view using Supabase digest',async()=>{
 process.env.IAM_SIGNING_KEY_HEX=key;
 const {db,calls}=database('tariff',{id:target,revision});
 const service=new SignedTariffService(db);
 assert.equal((await service.signed(request(['tariff.view']),target,'master','view')).id,target);
 await assert.rejects(service.signed(request([]),target,'master','view'),e=>e.getStatus()===403);
 assert.equal(calls.length,2);
});
test('permitted non-root Operator signs OCPP credential view; missing credential permission denied',async()=>{
 process.env.IAM_SIGNING_KEY_HEX=key;
 const {db,calls}=database('ocpp',{charger_id:target,ocpp_charger_id:sid,identity:'TEST',device_type:'unclassified',active_credential:false,active_version:null,last_version:0,revision});
 const service=new InventoryService(db);
 assert.equal((await service.ocppCredentialOperation(request(['charger.view','ocpp.identity.view','ocpp.credential.view']),target,'view')).device_type,'unclassified');
 await assert.rejects(service.ocppCredentialOperation(request(['charger.view','ocpp.identity.view']),target,'view'),e=>e.getStatus()===403);
 assert.equal(calls.length,2);
});
