const test=require('node:test');const assert=require('node:assert/strict');
const {normalizePhone,driverActor,nameOf}=require('../dist/modules/fleets/drivers');
test('Myanmar phone canonicalization',()=>assert.equal(normalizePhone('09123456789'),'+959123456789'));
test('Invalid phone rejected',()=>assert.throws(()=>normalizePhone('123')));
test('Manager cannot administer individual drivers',()=>assert.throws(()=>driverActor({identity:{id:'a',roles:['fleet_manager'],account_type:'fleet_manager'}},true)));
test('Manager actor scope',()=>assert.equal(driverActor({identity:{id:'a',roles:['fleet_manager'],account_type:'fleet_manager'}}).global,false));
test('Reject phone mutation',()=>assert.throws(()=>nameOf({full_name:'A',phone:'09'},false)));

test('Staff permission can administer individual and fleet drivers without root role',()=>{const req={identity:{id:'a',roles:['operator'],account_type:'application_user'}};assert.equal(driverActor(req,true).global,true);assert.equal(driverActor(req).global,true);});
