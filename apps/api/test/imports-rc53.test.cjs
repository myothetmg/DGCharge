const {test}=require('node:test');
const assert=require('node:assert/strict');
const {ImportsService}=require('../dist/modules/imports/imports');
const root={id:'root-test',roles:['root_admin'],account_type:'application_user',permissions:['fleet.create']};
const rows=[{fleet_code:'TEST-A',company_name:'Test A'}];
function fixture(){
 process.env.AUTH_JWT_SECRET='rc53-unit-test-secret-not-for-production';
 let prior=null, writes=0, transactions=0, batchId=null;
 const c={query:async(sql,args)=>{
 if(sql.includes('pg_advisory_xact_lock'))return {rows:[]};
 if(sql.includes("set_config('dgcharge.import_batch'")){
  assert.equal(args.length,1);
  assert.match(args[0],/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  batchId=args[0];
  return {rows:[{set_config:batchId}]};
 }
 if(sql.includes('SELECT request_hash'))return {rows:prior?[prior]:[]};
 if(sql.includes('INSERT INTO dg_import_commits')){
  assert.equal(args.length,8);
  assert.ok(batchId);
  assert.equal(args[4],batchId);
  assert.equal(args[5],'fleet-companies');
  assert.equal(args[6],null);
  const result=JSON.parse(args[3]);
  assert.equal(args[7],result.record_ids.length);
  prior={request_hash:args[2],result};
  return {rows:[]};
 }
 throw Error('Unexpected query '+sql);
 }};
 const s=new ImportsService({transaction:async fn=>{transactions++;return fn(c)}},{create:async()=>({id:'record-'+(++writes)})},{},{});
 s.preview=async()=>({ready:true,committed:false,errors:[]});
 return {s,stats:()=>({writes,transactions})};
}
async function payload(s){const p=await s.prepare(root,{type:'fleet-companies',rows});return {type:'fleet-companies',rows:p.rows,preview_reference:p.preview_reference,idempotency_key:'unit-test-key-0001',confirm:true};}
test('RC53 commit and replay return original ID',async()=>{const {s,stats}=fixture();const p=await payload(s);const a=await s.commit(root,p);assert.deepEqual(await s.commit(root,p),a);assert.equal(stats().writes,1);});
test('RC53 rejects missing confirmation before transaction',async()=>{const {s,stats}=fixture();const p=await payload(s);await assert.rejects(s.commit(root,{...p,confirm:false}),e=>e.getStatus()===400);assert.equal(stats().transactions,0);});
test('RC53 rejects tampered signature',async()=>{const {s}=fixture();const p=await payload(s);p.preview_reference+='x';await assert.rejects(s.commit(root,p),e=>e.getStatus()===400);});
test('RC53 rejects changed rows',async()=>{const {s}=fixture();const p=await payload(s);await assert.rejects(s.commit(root,{...p,rows:[{fleet_code:'TEST-B',company_name:'Test B'}]}),e=>e.getStatus()===403);});
test('RC53 rejects different actor',async()=>{const {s}=fixture();const p=await payload(s);await assert.rejects(s.commit({...root,id:'other'},p),e=>e.getStatus()===403);});
test('RC53 rejects expired uncommitted preview',async()=>{const {s,stats}=fixture();const now=Date.now;let p;try{Date.now=()=>now()-960000;p=await payload(s);}finally{Date.now=now;}await assert.rejects(s.commit(root,p),e=>e.getStatus()===400&&e.message==='Preview expired');assert.equal(stats().writes,0);});
test('RC53 rejects reused key for different valid payload',async()=>{const {s,stats}=fixture();await s.commit(root,await payload(s));const q=await s.prepare(root,{type:'fleet-companies',rows:[{fleet_code:'TEST-B',company_name:'Test B'}]});await assert.rejects(s.commit(root,{type:'fleet-companies',rows:q.rows,preview_reference:q.preview_reference,idempotency_key:'unit-test-key-0001',confirm:true}),e=>e.getStatus()===409);assert.equal(stats().writes,1);});
