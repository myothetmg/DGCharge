// Run only with the disposable PostgreSQL cluster. Every request uses the restored
// application role or auth service role. Test session and writes roll back together.
require('reflect-metadata')
const {Client}=require('pg'),fs=require('node:fs'),{spawn}=require('node:child_process')
const {randomUUID,randomBytes,createHash}=require('node:crypto')
const {NestFactory}=require('@nestjs/core')
const {Module}=require('@nestjs/common')
const {AuthService,BrowserAuthController}=require('../apps/api/dist/modules/auth/auth')
const {AuthenticationGuard,PermissionGuard}=require('../apps/api/dist/modules/auth/guards')
const {UsersService,UsersController,RolesController,PermissionsController}=require('../apps/api/dist/modules/users/users')
const {Database}=require('../apps/api/dist/core/database')
const {AuthDatabase}=require('../apps/api/dist/core/auth-database')
const {requestTracking,ResponseEnvelope,ErrorEnvelope}=require('../apps/api/dist/core/http')
const c=new Client({host:'127.0.0.1',port:56183,database:'isolated01f_acceptance',user:'postgres'})
let tail=Promise.resolve()
function access(role,work){
 const result=tail.then(async()=>{
  await c.query('savepoint api_request')
  try{
   await c.query('set local role '+role)
   const value=await work(c)
   await c.query('reset role')
   await c.query('release api_request')
   return value
  }catch(e){await c.query('rollback to api_request');throw e}
 })
 tail=result.catch(()=>{})
 return result
}
const adapter=role=>({query:(...a)=>access(role,conn=>conn.query(...a)),transaction:f=>access(role,f)})
class TestApp{}
Module({controllers:[BrowserAuthController,UsersController,RolesController,PermissionsController],
 providers:[UsersService,AuthService,AuthenticationGuard,PermissionGuard,
 {provide:Database,useValue:adapter('dgcharge_app')},{provide:AuthDatabase,useValue:adapter('dgcharge_auth_service')}]})(TestApp)

async function check(){
 const one=q=>document.querySelector(q),all=q=>Array.from(document.querySelectorAll(q))
 const until=async predicate=>{for(let i=0;i<500;i++){if(predicate())return;await new Promise(r=>setTimeout(r,50))}throw Error()}
 const button=(label,parent=document)=>Array.from(parent.querySelectorAll('button')).find(b=>b.textContent===label&&!b.disabled)
 const click=async label=>{await until(()=>button(label));button(label).click()}
 function set(name,value){const el=one('[name="'+name+'"]');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value);el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))}
 const close=async()=>{one('dialog header button').click();await until(()=>!one('dialog[open]'))}
 const route=async name=>{one('a[href="/admin/'+name+'"]').click();await until(()=>one('tbody tr'))}
 let step='session'
 try{
 await until(()=>one('tbody tr')&&one('.dg-admin-account strong')?.textContent)
 if(all('tbody tr:first-child button').length!==3)throw Error()
 step='focus'
 await click('Add user');await until(()=>document.activeElement.closest('dialog'))
 set('full_name','Discard me');await click('Cancel')
 await until(()=>all('dialog[open]').length===2);await click('Confirm');await until(()=>!one('dialog'))
 step='dismissal'
 await click('Add user');await until(()=>one('dialog[open]'));one('dialog').requestClose();await until(()=>!one('dialog'))
 step='create'
 await click('Add user');await until(()=>one('[name="full_name"]'))
 const code='test_'+crypto.randomUUID().slice(0,8)
 const nameField=one('input[name=full_name]');if(nameField.checkValidity()||!nameField.validationMessage)throw Error()
 set('full_name',code);set('email',code+'@example.invalid');set('username',code);set('initial_password',crypto.randomUUID());set('reason','UI regression')
 await until(()=>one('dialog input[type=checkbox]'));one('dialog input[type=checkbox]').click()
 await click('Create user');await until(()=>button('Edit user'))
 step='profile'
 const dialog=one('dialog')
 await click('Edit user');await until(()=>one('[name="full_name"]'))
 if(one('dialog')!==dialog)throw Error()
 set('full_name',code+' changed');set('reason','UI regression');set('transition','suspend')
 await click('Save');await click('Confirm');await until(()=>button('Edit user')&&one('dialog').textContent.includes('Suspended'))
 await close()
 step='filter'
 const search=one('input[type=search]')
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(search,code)
 search.dispatchEvent(new Event('input',{bubbles:true}))
 await until(()=>all('tbody tr').length===1&&one('tbody tr').textContent.includes(code))
 step='security'
 await until(()=>all('tbody tr').some(row=>row.textContent.includes(code)))
 button('Security',all('tbody tr').find(row=>row.textContent.includes(code))).click()
 await until(()=>one('dialog details')&&one('dialog input[type=password]'));await close()
 step='role'
 await route('roles');await click('Add role');await until(()=>one('[name=role_code]'))
 set('role_code',code);set('role_name',code);await click('Save')
 const row=()=>all('tbody tr').find(x=>x.textContent.includes(code))
 await until(row);button('View',row()).click();await click('Manage permissions')
 step='matrix'
 await until(()=>one('dialog fieldset input[type=checkbox]'))
 one('dialog fieldset input[type=checkbox]').click();await click('Save');await click('Confirm')
 await until(()=>!one('dialog')&&row()&&Number(row().cells[3].textContent)>0)
 button('View',row()).click();await click('Manage permissions');await until(()=>one('dialog input:checked'));await close()
 step='permission'
 await route('permissions');await until(()=>one('section table')&&all('.iam-catalog table').length>1)
 await click('View');await until(()=>one('dialog'));await close()
 step='language'
 const lang=one('.dg-language select');lang.value='my';lang.dispatchEvent(new Event('change',{bubbles:true}))
 await until(()=>document.documentElement.lang==='my'&&localStorage.getItem('dg.language')==='my'&&/[\u1000-\u109f]/.test(one('.iam-catalog table').textContent))
 step='logout'
 one('.dg-admin-account button').click();await until(()=>location.pathname.includes('login'))
 document.body.dataset.check='passed'
 }catch{document.body.dataset.check='failed-'+step}
}
let app
async function main(){
 await c.connect();await c.query('begin')
 const sid=randomUUID(),key=randomUUID(),refresh=randomBytes(32).toString('hex')
 await c.query("insert into user_sessions(id,user_id,session_family_id,expires_at,refresh_token_hash) select $1,ur.user_id,$1,now()+interval '15 minutes',$2 from user_roles ur join roles r on r.id=ur.role_id join users u on u.id=ur.user_id where r.role_code='root_admin' and u.status='active' limit 1",[sid,createHash('sha256').update(refresh).digest('hex')])
 app=await NestFactory.create(TestApp,{logger:false,abortOnError:false})
 app.use(requestTracking);app.setGlobalPrefix('api/v1');app.useGlobalInterceptors(new ResponseEnvelope());app.useGlobalFilters(new ErrorEnvelope())
 const server=app.getHttpAdapter().getInstance()
 server.get('/favicon.ico',(_req,res)=>res.sendStatus(204))
 server.use('/assets',require('express').static('apps/admin/dist/assets'))
 server.get('/admin/users',(req,res)=>{
 if(req.query.key!==key)return res.sendStatus(404)
 res.cookie('dg_staff_refresh',refresh,{httpOnly:true,sameSite:'strict',path:'/api/v1/auth/browser'})
 res.cookie('test',key,{httpOnly:true,sameSite:'strict'})
 res.send(fs.readFileSync('apps/admin/dist/index.html','utf8').replace('</body>',()=>'<script>('+check.toString()+')()</script></body>'))
 })
 server.use((req,res,next)=>{
 if(!req.headers.cookie?.split('; ').includes('test='+key))return res.sendStatus(403)
 res.on('finish',()=>{if(res.statusCode>=400)console.log(req.method,req.path.split('/')[3],res.statusCode)})
 next()
 })
 await app.listen(0,'127.0.0.1')
 process.env.PORT=String(app.getHttpServer().address().port)
 const profile=require('node:path').join(process.argv[2],randomUUID())
 const edge=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--inprivate','--user-data-dir='+profile,'--virtual-time-budget=240000','--dump-dom','http://127.0.0.1:'+process.env.PORT+'/admin/users?key='+key],{windowsHide:true,stdio:['ignore','pipe','ignore'],timeout:60000})
 let dom='';edge.stdout.on('data',b=>dom+=b)
 await new Promise(resolve=>edge.on('close',resolve))
 const result=dom.match(/data-check="([a-z0-9-]+)"/)?.[1]
 console.log('Edge + Nest',result||'missing');if(result!=='passed')process.exitCode=1
}
main().catch(e=>{console.log(e.name,e.code,e.stack?.split('\n')[1]);process.exitCode=1}).finally(async()=>{await app?.close();await tail;await c.query('rollback');await c.end()})
