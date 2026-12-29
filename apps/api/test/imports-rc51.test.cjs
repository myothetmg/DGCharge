const {test}=require('node:test');const assert=require('node:assert/strict');const {validateRow}=require('../dist/modules/imports/imports');
test('phone normalization',()=>assert.equal(validateRow('fleet-drivers',{phone:'09000000001',full_name:' Test '}).phone,'+959000000001'));
test('plate normalization',()=>assert.equal(validateRow('fleet-vehicles',{plate_number:' dg-001 '}).plate_number,'DG-001'));
test('reject extra field',()=>assert.throws(()=>validateRow('fleet-drivers',{phone:'09000000001',full_name:'Test',role:'root_admin'})));
test('fleet code',()=>assert.equal(validateRow('fleet-companies',{fleet_code:'abc',company_name:'Test'}).fleet_code,'ABC'));
