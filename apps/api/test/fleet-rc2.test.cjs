const test=require('node:test');const assert=require('node:assert/strict');const {fleetScope,FleetService,FleetsController}=require('../dist/fleet/fleet');
test('RC2 root global scope',()=>assert.equal(fleetScope({identity:{roles:['root_admin'],id:'root'}}),null));
test('RC2 manager scope',()=>assert.equal(fleetScope({identity:{roles:['fleet_manager'],id:'manager'}}),'manager'));
test('RC2 unrelated role denied',()=>assert.throws(()=>fleetScope({identity:{roles:['admin'],id:'a'}}),{status:403}));
test('RC2 unassigned detail denied',async()=>{const s=new FleetService({query:async()=>({rowCount:0,rows:[]})});await assert.rejects(s.detail('fleet','manager'),{status:403});});
test('RC2 manager mutation denied',()=>assert.throws(()=>new FleetsController({}).create({identity:{roles:['fleet_manager'],id:'m'}},{}),{status:403}));
