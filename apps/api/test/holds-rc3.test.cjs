const {test}=require('node:test');const assert=require('node:assert/strict');const {holdArgs,HoldService}=require('../dist/modules/wallets/holds');
const id='12345678-1234-1234-1234-123456789abc';const r={operation:'reserve',wallet_id:id,actor_id:id,amount:'9007199254740993',expires_at:'2030-01-01T00:00:00Z',idempotency_key:'rc3-test-key-0001'};
test('RC3 exact amount',()=>assert.equal(holdArgs(r)[3],r.amount));
test('RC3 reject numeric amount',()=>assert.throws(()=>holdArgs({...r,amount:10})));
test('RC3 reject overflow',()=>assert.throws(()=>holdArgs({...r,amount:'9223372036854775808'})));
test('RC3 reject missing expiry',()=>assert.throws(()=>holdArgs({...r,expires_at:undefined})));
test('RC3 reject reserve hold id',()=>assert.throws(()=>holdArgs({...r,hold_id:id})));
test('RC3 expire without amount',()=>assert.equal(holdArgs({...r,operation:'expire',hold_id:id,amount:undefined,expires_at:undefined})[3],null));
test('RC3 reject expire amount',()=>assert.throws(()=>holdArgs({...r,operation:'expire',hold_id:id,expires_at:undefined})));
test('signed hold uses supplied transaction',async t=>{
 const old=process.env.IAM_SIGNING_KEY_HEX;
 process.env.IAM_SIGNING_KEY_HEX=require('node:crypto').randomBytes(32).toString('hex');
 t.after(()=>{if(old===undefined)delete process.env.IAM_SIGNING_KEY_HEX;else process.env.IAM_SIGNING_KEY_HEX=old});
 const c={query:async(sql,args)=>{
 if(sql.includes('sha256'))return {rows:[{digest:require('node:crypto').createHash('sha256').update(args[0]).digest('hex')}]};
 assert.match(sql,/dg_wallet_hold_signed/);assert.equal(JSON.parse(args[4])[3],r.amount);
 assert.deepEqual(args.slice(0,2),[id,id]);
 assert.deepEqual(JSON.parse(args[4]),JSON.parse(JSON.stringify(holdArgs(r).slice(0,8))));
 const digest=require('node:crypto').createHash('sha256').update(args[4]).digest('hex');
 const expected=require('node:crypto').createHmac('sha256',Buffer.from(process.env.IAM_SIGNING_KEY_HEX,'hex')).update(['wallet.hold',id,id,args[2],digest].join('|')).digest('hex');
 assert.equal(args[3],expected);return {rows:[{result:{ok:true}}]};
 }};
 const db={withClient:async(client,work)=>{assert.equal(client,c);return work(client);}};
 assert.deepEqual(await new HoldService(db).execute(r,{id,sid:id},c),{ok:true});
});
test('hold rejects missing identity',async()=>assert.rejects(new HoldService({}).execute(r),{status:403}));
test('hold conflict mapping',async()=>assert.rejects(new HoldService({withClient:async()=>{throw {code:'23505'}}}).execute(r,{id,sid:id}),{status:409}));
