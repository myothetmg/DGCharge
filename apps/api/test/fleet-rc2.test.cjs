const test=require('node:test');const assert=require('node:assert/strict');const {fleetScope,FleetService,FleetsController}=require('../dist/modules/fleets/fleet');
test('RC2 root global scope',()=>assert.equal(fleetScope({identity:{roles:['root_admin'],account_type:'application_user',id:'root'}}),null));
test('RC2 manager scope',()=>assert.equal(fleetScope({identity:{roles:['fleet_manager'],account_type:'fleet_manager',id:'manager'}}),'manager'));
test('RC2 permitted staff global scope',()=>assert.equal(fleetScope({identity:{roles:['operator'],account_type:'application_user',id:'a'}}),null));
test('RC2 driver account denied',()=>assert.throws(()=>fleetScope({identity:{account_type:'driver',id:'a'}}),{status:403}));
test('RC2 unassigned detail denied',async()=>{const s=new FleetService({query:async()=>({rowCount:0,rows:[]})});await assert.rejects(s.detail('fleet','manager'),{status:403});});
test('RC2 manager mutation denied',()=>assert.throws(()=>new FleetsController({}).create({identity:{roles:['fleet_manager'],account_type:'fleet_manager',id:'m'}},{}),{status:403}));
