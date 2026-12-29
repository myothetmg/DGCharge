require('reflect-metadata')
const test=require('node:test'),assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {RolesController}=require('../dist/modules/users/users')
const req={identity:{roles:['root_admin'],id:randomUUID(),sid:randomUUID()}}
const admin={identity:{roles:['admin'],id:randomUUID(),sid:randomUUID()}}
const id=randomUUID(),pid=randomUUID(),body={permission_ids:[],expected_ids:[]}
process.env.IAM_SIGNING_KEY_HEX='a'.repeat(64)
function controller(code,verify=()=>{}){
 const c={query:async(sql,args)=>{
  if(sql.includes('sha256'))return {rows:[{hash:'b'.repeat(64)}]}
  assert.match(sql,/dg_role_permissions_replace_signed/)
  verify(args)
  if(code)throw Object.assign(new Error('database authorization'),{code})
  return {rows:[{id}]}
 }}
 return new RolesController({db:{transaction:fn=>fn(c)}})
}
test('matrix denies non-administrators',()=>assert.rejects(controller().replace({identity:{roles:['operator'],id:randomUUID(),sid:randomUUID()}},id,body),{status:403}))
test('matrix allows admin through signed database policy',()=>assert.doesNotReject(controller(undefined,args=>assert.equal(args[0],admin.identity.id)).replace(admin,id,{...body,permission_ids:[pid]})))
test('matrix returns forbidden for a protected role',()=>assert.rejects(controller('42501').replace(req,id,body),{status:403}))
test('matrix rejects stale selection',()=>assert.rejects(controller('55000').replace(req,id,{...body,expected_ids:[pid]}),{status:409}))
test('matrix requires explicit desired list',()=>assert.rejects(controller().replace(req,id,{}),{status:400}))
test('matrix rejects malformed permission',()=>assert.rejects(controller().replace(req,id,{...body,permission_ids:['bad']}),{status:400}))
test('matrix includes the complete expected and requested selections in the proof',async()=>assert.deepEqual(await controller(undefined,args=>assert.deepEqual(JSON.parse(args[6]),{expected_ids:[pid],permission_ids:[]})).replace(req,id,{...body,expected_ids:[pid]}),{id}))
test('matrix empty no-op',async()=>assert.deepEqual(await controller().replace(req,id,body),{id}))
