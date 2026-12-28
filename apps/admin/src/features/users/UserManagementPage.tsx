import { useNotification } from '../../components/notifications/NotificationProvider'
import {translate} from '../../i18n/administration-language'
import {useEffect,useState,type FormEvent} from 'react'
import {Eye,Pencil,Shield,Users,UserCheck,UserMinus,UserX,Plus,RefreshCw} from 'lucide-react'
import {Modal} from '../administration/Catalog'
type User={id:string;full_name:string;username:string;email:string;phone:string;status:string;scope?:string;station_scope:string;stations:string[];roles:string[]}
type Role={role_code:string;role_name:string;status:string;is_system_role:boolean}
type Station={id:string;station_name:string;city:string}
type Entry={id:string;permission_code:string;effect:string;inherited:boolean;created_at:string;reason?:string;action:string;expires_at:string;revoked_at:string}
const statuses=['active','inactive','suspended']
export default function AccessPage({token,my,permissions}:{token:string;my:boolean;permissions:string[];module:string}){
 const notifyMutation = useNotification(my)
 const t=translate(my),can=(p:string)=>permissions.includes(p)
 const [rows,list]=useState<User[]>([]),[total,count]=useState(0),[counts,summary]=useState<number[]>([]),[roles,options]=useState<Role[]>([]),[stations,places]=useState<Station[]>([])
 const [query,search]=useState(''),[status,filter]=useState(''),[role,byRole]=useState(''),[page,go]=useState(1),[revision,refresh]=useState(0)
 const [mode,show]=useState(''),[user,select]=useState<User>(),[busy,wait]=useState(false),[error,fail]=useState(false),[loading,load]=useState(false)
 const [ids,choose]=useState<string[]>([]),[scope,access]=useState('none'),[term,find]=useState(''),[assigned,assign]=useState<string[]>([])
 const [tab,switchTo]=useState(0),[audit,history]=useState<Entry[]>([]),[sessions,logins]=useState<Entry[]>([]),[effective,rules]=useState<Entry[]>([])
 const [problem,setProblem]=useState('')
 const [dirty,change]=useState(false),[confirm,ask]=useState(''),[pending,queue]=useState<object>({})
 const state=(s:string)=>({active:t('Active'),inactive:t('Inactive'),suspended:t('Suspended')} as Record<string,string>)[s]||s
 const accountText=(en:string,mm:string)=>my?mm:en
 const totalLabel=accountText('Total Users','\u1021\u101e\u102f\u1036\u1038\u1015\u103c\u102f\u101e\u1030 \u1005\u102f\u1005\u102f\u1015\u1031\u102b\u1004\u103a\u1038')
 const labels=[totalLabel,...statuses.map(state)]
 const name=t('Full name'),phone=t('Phone number'),email=t('Email address'),username=t('Username'),roleLabel=t('Roles'),statusLabel=t('Status'),all=t('All')
 const view=t('View'),edit=t('Edit'),security=t('Security'),add=accountText('Add New User','\u1021\u101e\u102f\u1036\u1038\u1015\u103c\u102f\u101e\u1030 \u1011\u100a\u103a\u1037\u101b\u1014\u103a'),cancel=t('Cancel'),save=t('Save'),reason=t('Reason for change'),placeholder=t('Search')
 const tabs=[t('Profile'),t('Roles & access'),t('Activity log')]
 const scopeLabels:Record<string,string>={none:t('No station access'),selected:t('Selected stations'),all:t('All stations')}
 const initial=t('Initial password'),reset=t('Reset password'),revoke=t('Revoke all sessions')
 const path='/users/'+user?.id
 async function api(p:string,method='GET',body?:object){
  try {
 const r=await fetch('/api/v1'+p,{method,cache:'no-store',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
 const j=await r.json();if(!r.ok||!j.success)throw Error(String(r.status));notifyMutation.success(method, p, body); return j.data
  } catch (error) { notifyMutation.error(method); throw error }

 }
 useEffect(()=>{let live=true;load(true);fail(false)
 const q=new URLSearchParams({page:String(page),limit:'20',search:query,...status?{status}:{},...role?{role}:{}})
 api('/users?'+q).then(data=>{if(live){list(data.items);count(data.total)}}).catch(()=>{if(live){fail(true);list([])}}).finally(()=>{if(live)load(false)})
 return()=>{live=false}},[query,page,status,role,token,revision])
 useEffect(()=>{let live=true
 Promise.all(['',...statuses].map(x=>api('/users?limit=1'+(x?'&status='+x:'')).then(j=>j.total))).then(a=>{if(live)summary(a)}).catch(()=>{if(live)fail(true)})
 if(can('role.view'))api('/roles').then(a=>{if(live)options(a)}).catch(()=>{if(live)fail(true)})
 if(can('station.view'))api('/users/station-options').then(a=>{if(live)places(a)}).catch(()=>{if(live)fail(true)})
 return()=>{live=false}},[token,revision])
 async function run(fn:()=>Promise<void>){if(busy)return;wait(true);fail(false);try{await fn()}catch(e){setProblem(e instanceof Error?e.message:'');fail(true)}finally{wait(false)}}
 function start(m:string,u?:User){select(u);show(m);change(false);ask('');switchTo(0);access(u?.station_scope||'none');choose(u?.stations||[]);assign(u?.roles||[]);find('');fail(false)}
 async function inspect(id:string,m:string){
 const p='/users/'+id
 const [u,a,l,e]=await Promise.all([api(p),can('user.view_audit')?api(p+'/audit-logs'):[],m==='security'&&can('user.sessions_manage')?api(p+'/sessions'):[],m==='security'&&can('permission.manage')&&can('permission.view')?api(p+'/effective'):[]])
 history(a);logins(l);rules(e);start(m,u)
 }
 function close(){if(!busy){if(dirty)ask('discard');else start(mode==='edit'?'view':'',user)}}
 function persist(body:object){ask('');void run(async()=>{
 await api(user?path:'/users',user?'PATCH':'POST',body)
 start('');refresh(x=>x+1)
 })}
 function submit(e:FormEvent<HTMLFormElement>){
 e.preventDefault();if(validation)return;const data=new FormData(e.currentTarget),v=(k:string)=>String(data.get(k)||'').trim()
 const identity={username:v('username'),email:v('email'),phone:v('phone')}
 const body={full_name:v('full_name'),reason:v('reason'),...(!user?{...identity,initial_password:data.get('initial_password')}:identity.username!==(user.username||'')||identity.email!==(user.email||'')||identity.phone!==(user.phone||'')?{identity}:{}),
 ...(!user||assigned.slice().sort().join()!==user.roles.slice().sort().join()?{roles:assigned}:{}),
 ...(!user||scope!==user.station_scope||scope==='selected'&&ids.slice().sort().join()!==user.stations.slice().sort().join()?{scope,stations:scope==='selected'?ids:[]}:{}),transition:v('transition')}
 if(body.transition){queue(body);ask('status')}else persist(body)
 }
 function securityForm(e:FormEvent<HTMLFormElement>,op:string,entry?:Entry){
 e.preventDefault();const form=e.currentTarget,data=Object.fromEntries(new FormData(form))
 void run(async()=>{
 if(entry&&data.effect==='inherit')await api(path+'/'+op+'/'+entry.id,'DELETE',{reason:data.reason})
 else await api(path+'/'+op,'POST',{...data,permission_code:entry?.permission_code})
 form.reset();start('');refresh(x=>x+1)
 })}
 const why=<label>{reason}<input name="reason" required maxLength={1000} pattern=".*\S.*"/></label>
 const note=error?<p role="alert">{t(problem==='409'?'This username, email or phone is already in use.':problem==='403'?'Access denied.':'Request failed. Check values and permissions, then refresh.')}</p>:busy||loading?<p role="status">{t('Loading…')}</p>:null
 const empty=t('No records')
 const activity=<section><h3>{tabs[2]}</h3>{audit.length?audit.map(a=><p key={a.id}>{a.created_at} · {a.action}{a.reason&&<small> · {t('Change reason')} — {a.reason}</small>}</p>):empty}</section>
 const staffRoles=roles.filter(r=>!['fleet_manager','fleet_driver','individual_driver','station_partner'].includes(r.role_code)&&(r.is_system_role===false||['root_admin','admin','operator','finance_operator','finance_officer','site_attendant'].includes(r.role_code)))
 const eligible=staffRoles.filter(r=>r.status==='active'&&r.role_code!=='root_admin')
 const visible=stations.filter(s=>(s.station_name+' '+(s.city||'')).toLowerCase().includes(term.toLowerCase()))
 const toggle=(a:string[],id:string)=>a.includes(id)?a.filter(x=>x!==id):[...a,id]
 const validation=!assigned.length?t('Select at least one role.'):!user&&assigned.length>5?t('Select up to five roles when creating a user.'):scope==='selected'&&!ids.length?t('Choose at least one station.'):scope==='all'&&assigned.includes('site_attendant')?t('Site attendants require explicit station assignments.'):''
 const protectedUser=user?.roles.includes('root_admin')
 const fields=[[name,user?.full_name],[username,user?.username],[email,user?.email],[phone,user?.phone],[statusLabel,state(user?.status||'')]]
 return <section className="iam-catalog dg-user-management">
 <div className="iam-stats">{labels.map((x,i)=><article key={x}><span className="iam-stat-icon">{[<Users/>,<UserCheck/>,<UserMinus/>,<UserX/>][i]}</span><div><span>{x}</span><b>{counts[i]??'—'}</b></div></article>)}</div>
 <header className="dg-user-toolbar"><input type="search" aria-label={placeholder} placeholder={placeholder} value={query} onChange={e=>{search(e.target.value);go(1)}}/>
 <select aria-label={roleLabel} value={role} onChange={e=>{byRole(e.target.value);go(1)}}><option value="">{roleLabel} · {all}</option>{staffRoles.map(r=><option key={r.role_code} value={r.role_code}>{r.role_name}</option>)}</select>
 <select aria-label={statusLabel} value={status} onChange={e=>{filter(e.target.value);go(1)}}><option value="">{statusLabel} · {all}</option>{statuses.map(s=><option key={s} value={s}>{state(s)}</option>)}</select>
 <button onClick={()=>refresh(x=>x+1)}><RefreshCw size={18}/>{t('Refresh')}</button>{can('user.create')&&<button className="iam-primary" disabled={busy} onClick={()=>start('add')}><Plus size={18}/>{add}</button>}</header>
 {!mode&&note}
 <div className="iam-table-wrap"><table><thead><tr>{[t('No.'),name,email,phone,roleLabel,statusLabel,t('Actions')].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>
 {rows.map((r,i)=><tr key={r.id}><td>{20*(page-1)+i+1}</td><td>{r.full_name}</td><td>{r.email||'—'}</td><td>{r.phone||'—'}</td><td><div className="iam-role-list">{r.roles.map(code=><span key={code} className="iam-role">{roles.find(x=>x.role_code===code)?.role_name||code.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase())}</span>)}</div></td><td><span className={'user-state '+r.status}>{state(r.status)}</span></td><td><div className="iam-actions">{(['view','edit','security']).map((m,j)=><button key={m} title={[view,edit,security][j]} aria-label={[view,edit,security][j]} disabled={busy||j===1&&(!can('user.update')||r.roles.includes('root_admin'))} onClick={()=>run(()=>inspect(r.id,m))}>{[<Eye size={18}/>,<Pencil size={18}/>,<Shield size={18}/>][j]}</button>)}</div></td></tr>)}
 </tbody></table></div>{!rows.length&&!loading&&empty}
 <footer className="iam-pagination"><span>{totalLabel}: {total}</span><button aria-label={t('Previous page')} disabled={page<=1} onClick={()=>go(page-1)}>←</button> {page} / {Math.max(1,Math.ceil(total/20))} <button aria-label={t('Next page')} disabled={page*20>=total} onClick={()=>go(page+1)}>→</button></footer>
 {mode&&<Modal title={(mode==='add'?add:mode==='view'?view:mode==='edit'?edit:security)+(user?' · '+user.full_name:'')} close={close}>
 {note}
 {mode==='view'&&user&&<><header className="iam-profile-tabs">{tabs.map((x,i)=><button key={x} aria-pressed={tab===i} onClick={()=>switchTo(i)}>{x}</button>)}</header>
 {tab===0?<div className="iam-profile-grid">{fields.map(([k,v])=><div key={k}><span>{k}</span><strong>{v||'—'}</strong></div>)}</div>:tab===1?<><p>{assigned.join(', ')}</p><p>{protectedUser?scopeLabels.all:scopeLabels[scope]}</p>{stations.filter(x=>ids.includes(x.id)).map(x=><p key={x.id}>{x.station_name} {x.city}</p>)}</>:activity}
 {can('user.update')&&!protectedUser&&<footer><button onClick={()=>start('edit',user)}>{accountText('Edit User','\u1021\u101e\u102f\u1036\u1038\u1015\u103c\u102f\u101e\u1030 \u1015\u103c\u1004\u103a\u1006\u1004\u103a\u101b\u1014\u103a')}</button></footer>}</>}
 {(mode==='add'||mode==='edit')&&<form className="iam-user-form" onSubmit={submit} onChange={()=>change(true)}><fieldset disabled={busy}>
 <label>{name}<input name="full_name" defaultValue={user?.full_name} required maxLength={150}/></label>
 <label>{username}<input name="username" defaultValue={user?.username} pattern="[A-Za-z0-9_.\-]{3,100}"/></label>
 <label>{email}<input name="email" type="email" required={!user||!!user.email} defaultValue={user?.email}/></label>
 <label>{phone}<input name="phone" type="tel" pattern="[+]?[0-9]{7,15}" defaultValue={user?.phone}/></label>
 {!user&&<label>{initial}<input type="password" name="initial_password" autoComplete="new-password" minLength={12} maxLength={1024} required/></label>}
 <fieldset disabled={!!user&&!can('user.assign_role')}><legend>{roleLabel} {user?'':t('(1–5)')}</legend>{eligible.map(r=><label key={r.role_code}><input type="checkbox" checked={assigned.includes(r.role_code)} onChange={()=>assign(toggle(assigned,r.role_code))}/>{r.role_name}</label>)}</fieldset>
 <fieldset disabled={!can('station.view')||!can('user.assign_role')}><legend>{tabs[1]}</legend><select aria-label={tabs[1]} value={scope} onChange={e=>access(e.target.value)}>{Object.entries(scopeLabels).map(([k,v])=><option key={k} value={k} disabled={k==='all'&&assigned.includes('site_attendant')}>{v}</option>)}</select>
 {scope==='selected'&&<><input type="search" aria-label={placeholder} placeholder={placeholder} value={term} onChange={e=>find(e.target.value)}/><button type="button" onClick={()=>{choose([...new Set([...ids,...visible.map(s=>s.id)])]);change(true)}}>{t('Select all')}</button> {ids.length}
 {visible.map(s=><label key={s.id}><input type="checkbox" checked={ids.includes(s.id)} onChange={()=>choose(toggle(ids,s.id))}/>{s.station_name} · {s.city}</label>)}</>}</fieldset>
 {user&&<label>{statusLabel}<select name="transition"><option value="">{state(user.status)}</option>{(user.status==='active'?['deactivate','suspend']:user.status==='suspended'?['reactivate']:user.status==='inactive'?['activate']:[]).filter(x=>can('user.'+x)).map(x=><option key={x} value={x}>{state(x==='deactivate'?'inactive':x==='suspend'?'suspended':'active')}</option>)}</select></label>}
 {why}{validation&&<small role="status">{validation}</small>}<footer><button type="button" onClick={close}>{cancel}</button><button disabled={!!validation}>{user?save:accountText('Create User','\u1021\u101e\u102f\u1036\u1038\u1015\u103c\u102f\u101e\u1030 \u1016\u1014\u103a\u1010\u102e\u1038\u101b\u1014\u103a')}</button></footer></fieldset></form>}

 {mode==='security'&&<fieldset disabled={busy} onChange={()=>change(true)}>
 {!protectedUser&&can('user.password_reset')&&<form onSubmit={e=>securityForm(e,'password-reset')}><label>{reset}<input type="password" name="new_password" autoComplete="new-password" minLength={12} required/></label>{why}<button>{reset}</button></form>}
 <h3>{t('Login sessions')}</h3>
 {sessions.length?sessions.map(s=><p key={s.id}>{s.created_at} · {s.revoked_at?t('Revoked'):Date.parse(s.expires_at)<=Date.now()?t('Expired'):state('active')}</p>):empty}
 {!protectedUser&&can('user.sessions_manage')&&<form onSubmit={e=>securityForm(e,'sessions/revoke-all')}>{why}<button>{revoke}</button></form>}
 {activity}
 <h3>{t('Permission overrides')}</h3>
 {effective.map(p=><details key={p.permission_code}><summary>{p.permission_code} · {t('Inherited')} {p.inherited?'✓':'×'} · {t('Effective')} {(p.effect?p.effect==='allow':p.inherited)?'✓':'×'}</summary>
 {!protectedUser&&<form onSubmit={e=>securityForm(e,'permission-overrides',p)}><select name="effect" aria-label={p.permission_code} defaultValue={p.effect||'inherit'}><option value="inherit" disabled={!p.id}>{t('Inherit')}</option><option value="allow">{t('Allow')}</option><option value="deny">{t('Deny')}</option></select>{why}<button>{save}</button></form>}</details>)}
 </fieldset>}
 {confirm&&<Modal compact title={confirm==='status'?t('Confirm account status change?'):t('Discard changes?')} close={()=>ask('')}><footer><button onClick={()=>ask('')}>{cancel}</button><button onClick={()=>confirm==='status'?persist(pending):start(mode==='edit'?'view':'',user)}>{t('Confirm')}</button></footer></Modal>}
 </Modal>}
 </section>
}