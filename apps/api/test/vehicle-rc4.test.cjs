const test=require('node:test');const assert=require('node:assert/strict');const {plate,fields}=require('../dist/modules/fleets/vehicles');
test('plate normalization',()=>assert.equal(plate(' ygn-1a-1234 '),'YGN-1A-1234'));
test('blank plate rejected',()=>assert.throws(()=>plate(' ')));
test('ownership injection rejected',()=>assert.throws(()=>fields({plate_number:'TEST-1',owner_fleet_id:'x'},true)));
test('plate update rejected',()=>assert.throws(()=>fields({plate_number:'TEST-2'},false)));
test('optional brand and model',()=>assert.deepEqual(fields({plate_number:'TEST-1'},true),{plate_number:'TEST-1'}));
test('nullable brand update',()=>assert.deepEqual(fields({brand:null},false),{brand:null}));
