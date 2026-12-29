require('reflect-metadata')
const test=require('node:test'),assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {RolesController}=require('../dist/users/users')
const req={identity:{roles:['root_admin'],id:randomUUID(),sid:randomUUID()}}
const id=randomUUID(),pid=randomUUID(),body={permission_ids:[],expected_ids:[]}
function controller(system=false){
 const c={query:async sql=>({rows:sql.includes('FROM roles')?[{role_code:'example',is_system_role:system}]:[]})}
 return new RolesController({db:{transaction:fn=>fn(c)}})
}
test('matrix denies non-root',()=>assert.rejects(controller().replace({},id,body),{status:403}))
test('matrix protects system roles',()=>assert.rejects(controller(true).replace(req,id,body),{status:403}))
test('matrix rejects stale selection',()=>assert.rejects(controller().replace(req,id,{...body,expected_ids:[pid]}),{status:409}))
test('matrix requires explicit desired list',()=>assert.rejects(controller().replace(req,id,{}),{status:400}))
test('matrix rejects malformed permission',()=>assert.rejects(controller().replace(req,id,{...body,permission_ids:['bad']}),{status:400}))
test('matrix empty no-op',async()=>assert.deepEqual(await controller().replace(req,id,body),{id}))
