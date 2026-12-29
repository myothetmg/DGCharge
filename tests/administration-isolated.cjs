const {Client}=require('pg'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto')
const {UsersService,UsersController,RolesController}=require('../apps/api/dist/modules/users/users')
const {ScopeService}=require('../apps/api/dist/modules/auth/guards')
const c=new Client({host:'127.0.0.1',port:56183,database:'isolated01f_acceptance',user:'postgres'})
const q=(...args)=>c.query(...args), first=async(...args)=>(await q(...args)).rows[0]
let step='start'
async function reject(fn){
 await q('savepoint expected')
 try{await fn()}catch(e){await q('rollback to expected');if([400,403,409].includes(e.status)||['42501','23505'].includes(e.code))return;throw e}
 throw Error('expected rejection')
}
async function main(){
 await c.connect()
 assert.equal((await first('select current_database() db')).db,'isolated01f_acceptance')
 await q('BEGIN')
 const actor=(await first("select user_id from user_roles join roles on roles.id=role_id join users on users.id=user_id where role_code='root_admin' and users.status='active' limit 1")).user_id
 const sid=randomUUID()
 async function session(id,uid){await q("insert into user_sessions(id,user_id,session_family_id,expires_at) values($1,$2,$1,now()+interval '30 minutes')",[id,uid])}
 await session(sid,actor)
 const identity={actor,sid},req={identity:{roles:['root_admin'],id:actor,sid}}
 let legacy,replay,lastChange,lastRevoke,lastCredential
 const signedClient={query:(sql,args)=>{if(sql.includes('dg_iam_manage_signed'))legacy=[sql,args]
 if(sql.includes('dg_iam_change_signed'))lastChange=[sql,args]
 if(sql.includes('dg_iam_revoke_sessions_signed'))lastRevoke=[sql,args]
 if(sql.includes('dg_iam_credential_signed'))lastCredential=[sql,args]
 if(sql.includes('dg_iam_manage_json_signed'))replay=[sql,args];return q(sql,args)}}
 const db={query:q,transaction:fn=>fn(signedClient)}
 const s=new UsersService(db),u=new UsersController(s),r=new RolesController(s),sc=new ScopeService(db)
 await q('set local role dgcharge_app')
 const station=(await u.stations(req))[0].id
 const reason='isolated regression'
 step='role creation'
 const role=await r.create(req,{role_code:'qa_'+randomUUID().slice(0,8),role_name:'Regression'})
 step='nonce replay'
 await denied(()=>q(...replay),'42501')
 const tampered=[...replay[1]];tampered[4]=randomUUID()
 await denied(()=>q(replay[0],tampered),'42501')
 const expired=[...replay[1]];expired[2]=Math.floor(Date.now()/1000)-1
 await denied(()=>q(replay[0],expired),'42501')
 step='matrix'
 const pid=(await first("select id from permissions where permission_code='cash.verify'")).id
 await r.replace(req,role.id,{expected_ids:[],permission_ids:[pid]})
 await reject(()=>r.replace(req,role.id,{expected_ids:[pid],permission_ids:[randomUUID()]}))
 assert.equal((await r.assigned(req,role.id))[0].id,pid)
 step='create'
 const email=randomUUID()+'@example.invalid'
 const password=randomUUID()
 const {id}=await s.create(identity,{email,full_name:'Regression',initial_password:password,roles:['operator',role.role_code],username:'qa_'+randomUUID().slice(0,10),reason})
 step='credential replay'
 await denied(()=>q(...lastCredential),'42501')
 step='authenticated profile'
 const {AuthService}=require('../apps/api/dist/modules/auth/auth')
 const auth=new AuthService(db,{query:async(...args)=>{
 await q('reset role');await q('set local role dgcharge_auth_service')
 const result=await q(...args);await q('reset role');await q('set local role dgcharge_app');return result
 }})
 const login=await auth.login({email,password})
 assert.equal(login.user.full_name,'Regression')
 assert.equal((await auth.identity('Bearer '+login.access_token)).full_name,'Regression')
 step='legacy signed management'
 const {signedManage,signedManageJson}=require('../apps/api/dist/modules/users/iam-signing')
 const tempRole=randomUUID()
 await signedManage(signedClient,identity,tempRole,'role.create','qa_'+randomUUID().slice(0,8),'Unassigned')
 await denied(()=>q(...legacy),'42501')
 await r.update(req,tempRole,{role_name:'Temporary role'})
 await r.grant(req,tempRole,{permission_ids:[pid]})
 await r.revoke(req,tempRole,pid)
 const allPermissions=(await q('select id from permissions')).rows.map(p=>p.id)
 assert.ok(allPermissions.length>50)
 await r.replace(req,tempRole,{permission_ids:allPermissions,expected_ids:[]})
 assert.equal((await r.assigned(req,tempRole)).length,allPermissions.length)
 await assert.rejects(r.replace(req,tempRole,{permission_ids:[],expected_ids:[]}),{status:409})
 await r.replace(req,tempRole,{permission_ids:[],expected_ids:allPermissions})
 assert.deepEqual(await r.assigned(req,tempRole),[])
 await r.remove(req,tempRole)
 const rootRole=(await first("select id from roles where role_code='root_admin'")).id
 await reject(()=>r.update(req,rootRole,{role_name:'Protected'}))
 await reject(()=>r.grant(req,rootRole,{permission_ids:[pid]}))
 await reject(()=>s.update(identity,id,{roles:['root_admin'],reason}))
 await reject(()=>s.update(identity,id,{roles:['operator','missing_role'],reason}))
 assert.deepEqual((await s.detail(id)).roles.sort(),['operator',role.role_code].sort())
 await u.assign(req,id,{role_codes:['finance_officer'],reason})
 await u.unassign(req,id,'finance_officer')
 assert.ok(!(await s.detail(id)).roles.includes('finance_officer'))
 step='unauthorized caller'
 const foreignSession=randomUUID()
 await q('reset role');await session(foreignSession,id);await q('set local role dgcharge_app')
 await reject(()=>signedManageJson(c,{actor:id,sid:foreignSession},role.id,'role.update',{name:'Not permitted'}))
 const {AccessCheckController,PermissionGuard}=require('../apps/api/dist/modules/auth/guards')
 const {Reflector}=require('@nestjs/core')
 const {StationsController,ChargersController,EvsesController,ConnectorsController}=require('../apps/api/dist/modules/inventory/inventory')
 const endpoints=new AccessCheckController(sc),guard=new PermissionGuard(new Reflector())
 const operator={identity:{id,roles:['operator'],permissions:['station.view']}}
 const context=fn=>({getHandler:()=>fn,getClass:()=>AccessCheckController,switchToHttp:()=>({getRequest:()=>operator})})
 assert.equal(guard.canActivate(context(endpoints.stationAt)),true)
 assert.throws(()=>guard.canActivate(context(endpoints.financeAt)),{status:403})
 for(const Controller of [StationsController,ChargersController,EvsesController,ConnectorsController]){
   const controller=new Controller({})
   assert.throws(()=>controller.list(operator,{}),{status:403})
   assert.throws(()=>controller.create(operator,{}),{status:403})
 }
 await assert.rejects(endpoints.stationAt(operator,station),{status:403})
 await s.update(identity,id,{scope:'selected',stations:[station],reason})
 assert.deepEqual(await endpoints.stationAt(operator,station),{allowed:true})
 await s.update(identity,id,{scope:'all',stations:[],reason})
 assert.deepEqual(await endpoints.stationAt(operator,station),{allowed:true})
 await s.update(identity,id,{scope:'none',stations:[],reason})
 await assert.rejects(endpoints.stationAt(operator,station),{status:403})
 console.log('Legacy management, bulk permissions, role rollback and operations checks passed')
 step='identity'
 const beforeEdit=await auth.login({email,password})
 await auth.identity('Bearer '+beforeEdit.access_token)
  const update=b=>s.update(identity,id,{reason,...b})
 await update({identity:{email:'b'+email,username:null,phone:null},full_name:'Updated'})
 assert.equal((await s.detail(id)).email,'b'+email)
 await assert.rejects(auth.identity('Bearer '+beforeEdit.access_token),{status:401})
 await reject(()=>update({identity:{email:(undefined),username:null}}))
 const duplicate=(await first('select email from users where id=$1',[actor])).email
 await reject(()=>update({full_name:'Rollback',identity:{email:duplicate}}))
 assert.equal((await s.detail(id)).full_name,'Updated')
 await reject(()=>s.update(identity,actor,{full_name:'Blocked',reason}))
 step='normalized duplicate and verification'
 const suffix=randomUUID().slice(0,8)
 await update({identity:{email:'b'+email,username:'user_'+suffix,phone:'+95912345678901'}})
 await reject(()=>s.create(identity,{email:'c'+email,full_name:'Duplicate',initial_password:password,roles:['operator'],phone:'0912345678901'}))
 await reject(()=>s.create(identity,{email:'d'+email,full_name:'Duplicate',initial_password:password,roles:['operator'],username:'USER_'+suffix,reason}))
 assert.equal((await first('select count(*)::int n from users where email in ($1,$2)',['c'+email,'d'+email])).n,0)
 await q('reset role')
 await q('update users set email_verified_at=now(),phone_verified_at=now() where id=$1',[id])
 await q('set local role dgcharge_app')
 await update({identity:{email:'e'+email,phone:null,username:null}})
 assert.deepEqual(await first('select email_verified_at,phone_verified_at from users where id=$1',[id]),{email_verified_at:null,phone_verified_at:null})
 await denied(()=>q("update users set station_scope='all' where id=$1",[id]),'42501')
 step='scope and session'
 await q('reset role')
 const other=randomUUID()
 await session(other,id)
 await q('set local role dgcharge_app')
 await update({roles:['finance_operator',role.role_code],scope:'all'})
 assert.ok((await first('select revoked_at from user_sessions where id=$1',[other])).revoked_at)
 const check=()=>sc.assertAssigned({id,roles:['finance_operator']},'station',station)
 const cash=async expected=>{
 await q('reset role');await q('set local role dgcharge_payment_owner')
 assert.equal((await first("select dg_cash_actor($1,'finance_operator','cash.verify',$2) ok",[id,station])).ok,expected)
 await q('reset role');await q('set local role dgcharge_app')
 }
 await check();await cash(true)
 await reject(()=>update({roles:['site_attendant']}))
 const finance={identity:{id,roles:['finance_operator'],permissions:['finance.view']}}
 assert.equal(guard.canActivate({...context(endpoints.financeAt),switchToHttp:()=>({getRequest:()=>finance})}),true)
 await endpoints.financeAt(finance,station)
 await update({scope:'none',stations:[]});await reject(check);await cash(false)
 await assert.rejects(endpoints.financeAt(finance,station),{status:403})
 await update({scope:'selected',stations:[station]});await check();await cash(true)
 step='station negative'
 await reject(()=>sc.assertAssigned({id,roles:['finance_operator']},'station',randomUUID()))
 step='override'
 const input={permission_code:'cash.verify',reason}
 await u.override(req,id,{...input,effect:'deny'});await cash(false)
 const deniedLogin=await auth.login({email:'e'+email,password})
 assert.equal(deniedLogin.user.permissions.includes('cash.verify'),false)
 const entry=(await u.effective(req,id)).find(x=>x.permission_code===input.permission_code)
 assert.ok(entry.inherited);assert.equal(entry.effect,'deny')
 await u.clearOverride(req,id,entry.id,{reason});await cash(true)
 assert.ok((await auth.login({email:'e'+email,password})).user.permissions.includes('cash.verify'))
 await u.override(req,id,{...input,effect:'allow'});await cash(true)
 step='finance fixtures'
 const attendant=(await s.create(identity,{email:randomUUID()+'@example.invalid',full_name:'Test collector',initial_password:randomUUID(),roles:['site_attendant'],scope:'selected',stations:[station],reason})).id
 await u.override(req,attendant,{permission_code:'cash.report',effect:'allow',reason})
 await q('reset role')
 let collectorSession=randomUUID(),operatorSession=randomUUID(),wallet=randomUUID(),driver=randomUUID(),payer=randomUUID(),key=randomUUID()
 await session(collectorSession,attendant)
 await session(operatorSession,id)
 await q("update stations set status='active' where id=$1",[station])
 await q("insert into users(id,status) values($1,'active')",[payer])
 await q("insert into drivers(id,user_id,driver_type,driver_status) values($1,$2,'individual','active')",[driver,payer])
 await q("insert into wallets(id,wallet_code,wallet_type,status,owner_driver_id) values($1,$2,'personal','active',$3)",[wallet,randomUUID(),driver])
 await q("insert into wallet_accounts(wallet_id,account_code,status) values($1,'MAIN','active')",[wallet])
 await q("insert into payment_methods(method_code,is_enabled,supported_for_topup) values('cash',true,true)")
 const future=(await first("insert into stations(station_code,station_name,status) values($1,'Future test station','active') returning id",[randomUUID().slice(0,12)])).id
 await q('set local role dgcharge_app')
 const sign=parts=>require('crypto').createHmac('sha256',Buffer.from(process.env.IAM_SIGNING_KEY_HEX,'hex')).update(parts.join('|')).digest('hex')
 const exp=()=>Math.floor(Date.now()/1000)+25
 const report=async(st,amount='1300')=>{
   const expires=exp(),proof=sign(['report',attendant,collectorSession,expires,wallet,st,id,amount,key])
   return (await first('select dg_cash_report_signed($1,$2,$3,$4,$5,$6,$7,$8,$9) result',[attendant,wallet,st,id,amount,key,collectorSession,expires,proof])).result
 }
 const settle=async cashId=>{
   const expires=exp(),proof=sign(['settle',id,operatorSession,expires,cashId])
   return (await first('select dg_cash_settle_signed($1,$2,$3,$4,$5) result',[id,cashId,operatorSession,expires,proof])).result
 }
 async function denied(fn,code){
   await q('savepoint negative')
   await assert.rejects(fn,e=>e.code===code)
   await q('rollback to negative')
 }
 step='collector isolation'
 await denied(()=>report(future),'42501')
 await denied(()=>q("select dg_post_wallet_rc2($1,'credit',1300,'topup',$2,$3,$4)",[wallet,randomUUID(),key,id]),'42501')
 step='signed report'
 const ticket=await report(station)
 assert.equal((await report(station)).id,ticket.id)
 await denied(()=>report(station,'1400'),'23505')
 step='finance isolation'
 await update({scope:'none',stations:[]})
 async function renew(){
   await q('reset role')
   const next=randomUUID()
   await session(next,id)
   await q('set local role dgcharge_app')
   operatorSession=next
 }
 await renew()
 await denied(()=>report(station),'42501')
 await denied(()=>settle(ticket.id),'P0002')
 await update({scope:'selected',stations:[future]});await renew()
 await denied(()=>settle(ticket.id),'P0002')
 await update({scope:'all',stations:[]});await renew()
 await sc.assertAssigned({id,roles:['finance_operator']},'station',future)
 await reject(()=>sc.assertAssigned({id:attendant,roles:['site_attendant']},'station',future))
 step='signed settlement'
 await q('savepoint settlement')
 assert.equal((await settle(ticket.id)).status,'settled')
 assert.equal((await settle(ticket.id)).status,'settled')
 await q('reset role')
 const ledger=async()=> (await q('select amount::text,direction,reference_type,reference_id,created_by,idempotency_key from wallet_transactions where wallet_id=$1',[wallet])).rows
 assert.deepEqual(await ledger(),[{amount:'1300',direction:'credit',reference_type:'topup',reference_id:ticket.payment_id,created_by:id,idempotency_key:'cash-settle:'+ticket.id}])
 await q('rollback to settlement')
 await q('reset role')
 assert.equal((await ledger()).length,0)
 assert.equal((await first('select status from payments where id=$1',[ticket.payment_id])).status,'pending')
 await q('set local role dgcharge_app')
 console.log('Cash report, scope, key conflict, settlement idempotency and ledger rollback passed')
 step='status'
 await reject(()=>s.status(identity,id,'activate',{reason}))
 await reject(()=>s.status(identity,id,'suspend',{reason:''}))
 const revoked=async()=>assert.equal((await first('select revocation_reason from user_sessions where id=$1',[operatorSession])).revocation_reason,'administrative')
 for(const op of ['deactivate','activate','suspend','reactivate']){
   await s.status(identity,id,op,{reason})
   await denied(()=>q(...lastChange),'42501')
 }
 await revoked()
 await renew()
 step='password'
 const replacement=randomUUID()
 await u.reset(req,id,{reason,new_password:replacement})
 await assert.rejects(auth.login({email:'e'+email,password}),{status:401})
 assert.equal((await auth.login({email:'e'+email,password:replacement})).user.id,id)
 await revoked()
 await denied(()=>q(...lastCredential),'42501')
 await renew()
 step='revoke'
 await u.revokeSessions(req,id,{reason})
 await revoked()
 await denied(()=>q(...lastRevoke),'42501')
 const audit=await u.audit(req,id)
 for(const action of ['user.create','user.password_reset','iam.manage.user.identity','iam.manage.user.scope','iam.manage.user.replace','iam.manage.override.set','iam.change.suspend','user.sessions_revoke'])assert.ok(audit.some(x=>x.action===action),action)
 assert.ok(audit.some(x=>x.reason===reason))
 assert.equal(JSON.stringify(audit).includes(password),false)
 console.log('Isolated administration checks passed')
}
main().catch(e=>{console.error(step,e.code,e.status,e.name,e.stack?.split("\n")[1],e.routine,e.table,e.constraint,e.where?.split('\n').at(-1)?.slice(0,110));process.exitCode=1}).finally(async()=>{await q('ROLLBACK');await c.end()})
