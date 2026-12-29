const {test}=require('node:test');const assert=require('node:assert/strict');const {owner,status,root,driver,manager,WalletService}=require('../dist/wallet/wallet');
const id='00000000-0000-4000-8000-000000000001';
test('wallet owner types',()=>{for(const type of ['personal','fleet'])assert.deepEqual(owner({wallet_type:type,owner_id:id}),{type,id});});
test('wallet rejects initial balance injection',()=>assert.throws(()=>owner({wallet_type:'personal',owner_id:id,available_balance:100}))); 
test('wallet rejects invalid owner',()=>assert.throws(()=>owner({wallet_type:'other',owner_id:id}))); 
test('wallet status restricted',()=>{assert.equal(status({status:'frozen'}),'frozen');assert.throws(()=>status({status:'closed'}));});
test('wallet role boundaries',()=>{assert.throws(()=>root({roles:['finance_officer']}));assert.throws(()=>driver({roles:['fleet_manager']}));assert.throws(()=>manager({roles:['operator']}));});
test('wallet own query scoped by user',async()=>{const s=new WalletService({query:async(sql,args)=>{assert.match(sql,/d.user_id=\$1/);assert.deepEqual(args,[id]);return {rows:[]};}});assert.deepEqual(await s.me({id,roles:['fleet_driver']}),[]);});
test('wallet fleet scope in query',async()=>{const s=new WalletService({query:async(sql,args)=>{assert.match(sql,/revoked_at IS NULL/);assert.deepEqual(args,[id,false,id]);return {rows:[],rowCount:0};}});await assert.rejects(s.fleet({id,roles:['fleet_manager']},id),e=>e.getStatus()===404);});
