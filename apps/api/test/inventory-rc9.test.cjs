const {test}=require('node:test');
const assert=require('node:assert/strict');
const {InventoryService,StationsController}=require('../dist/modules/inventory/inventory');
const id='34179753-2827-4ca9-82a8-62be5e960ccb';
function fixture(row,fail){const calls=[];const service=new InventoryService({transaction:async fn=>fn({query:async(sql,args)=>{calls.push({sql,args});if(sql.startsWith('SELECT'))return {rows:row?[row]:[]};if(sql.startsWith('DELETE')&&fail)throw Object.assign(new Error('FK'),{code:'23503'});return {rowCount:1,rows:[{id}]};}})});return {service,calls};}
test('RC9 confirmation required before transaction',async()=>{const {service,calls}=fixture(null);await assert.rejects(service.hardDelete('stations',id,id,{}),e=>e.getStatus()===400);assert.equal(calls.length,0);});
test('RC9 active station blocked',async()=>{const {service,calls}=fixture({id,status:'active'});await assert.rejects(service.hardDelete('stations',id,id,{confirm:true}),e=>e.getStatus()===409);assert.equal(calls.length,1);});
test('RC9 missing resource blocked',async()=>{const {service}=fixture(null);await assert.rejects(service.hardDelete('stations',id,id,{confirm:true}),e=>e.getStatus()===404);});
test('RC9 FK rejection mapped to conflict',async()=>{const {service,calls}=fixture({id,status:'inactive'},true);await assert.rejects(service.hardDelete('stations',id,id,{confirm:true}),e=>e.getStatus()===409);assert.equal(calls.length,2);});
test('RC9 successful delete records audit',async()=>{const {service,calls}=fixture({id,status:'inactive'});assert.deepEqual(await service.hardDelete('stations',id,id,{confirm:true}),{id,deleted:true});assert.match(calls[2].sql,/INSERT INTO audit_logs/);assert.equal(calls[2].args[1],'stations.delete');});
test('RC9 permitted operator reaches station operation',async()=>{const {service}=fixture({id,status:'inactive'});assert.deepEqual(await new StationsController(service).remove({identity:{roles:['operator'],permissions:['station.delete'],account_type:'application_user',id}},id,{confirm:true}),{id,deleted:true});});
test('RC9 non-staff controller rejected',()=>{const {service}=fixture(null);assert.throws(()=>new StationsController(service).remove({identity:{account_type:'driver',id}},id,{confirm:true}),e=>e.getStatus()===403);});
