import { useNotification } from '../../components/notifications/NotificationProvider'
import {translate,permissionLabel} from '../../i18n/administration-language'
import {useEffect,useState,useRef,type ReactNode} from 'react'
import '../../styles/catalog.css'
import {Shield,LockKeyhole,Plus,RefreshCw,Eye,ListChecks} from 'lucide-react'
type Item={id:string;role_code:string;role_name:string;is_system_role:boolean;can_manage_permissions?:boolean;permission_code:string;module_code:string;action_code:string;description:string;assigned_roles:string[];user_count:number;permission_count:number;status:string}
export function Modal({title,close,children,compact=false,chargerWorkspace}:{title:string;close:()=>void;children:ReactNode;compact?:boolean;chargerWorkspace?:{maximized:boolean;toggle:()=>void;subtitle:string}}){
 const t=translate(document.documentElement.lang==='my')
 function validate(el:EventTarget){
   if(!(el instanceof HTMLInputElement))return
   el.setCustomValidity('')
   if(el.validity.valid)return
   const message=el.validity.valueMissing?'This field is required.':
    el.type==='email'?'Enter a valid email address.':
    el.type==='password'?'Use at least 12 characters.':
    el.type==='tel'?'Use 7 to 15 digits, optionally starting with +.':'Check the format of this value.'
   el.setCustomValidity(t(message))
 }
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const d=ref.current!;const area=document.querySelector('.dg-admin-content');
 const fit=()=>{if(compact||!area)return;const r=area.getBoundingClientRect();const header=document.querySelector('.dg-admin-header')?.getBoundingClientRect();const top=Math.max(r.top,header?.bottom||0,0)+12;const left=Math.max(0,r.left)+12;d.style.setProperty('--workspace-top',`${top}px`);d.style.setProperty('--workspace-left',`${left}px`);d.style.setProperty('--workspace-width',`${Math.max(0,Math.min(r.right,window.innerWidth)-left-12)}px`);d.style.setProperty('--workspace-height',`${Math.max(0,window.innerHeight-top-12)}px`)};
 fit();d.showModal();const observer=new ResizeObserver(fit);if(area)observer.observe(area);window.addEventListener('resize',fit);window.addEventListener('scroll',fit,true);return ()=>{observer.disconnect();window.removeEventListener('resize',fit);window.removeEventListener('scroll',fit,true);d.close()}},[compact])
 return <dialog onInvalidCapture={e=>validate(e.target)} onInputCapture={e=>validate(e.target)} className={"iam-dialog "+(compact?"iam-compact":"iam-workspace")+(chargerWorkspace?" dg-charger-dialog"+(chargerWorkspace.maximized?" dg-charger-maximized":""):"")} ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();close()}}><header>{chargerWorkspace?<><div><h2>ϟ DGCharge | {title}</h2><small>{chargerWorkspace.subtitle}</small></div><div className="dg-charger-window-actions"><button type="button" aria-label={chargerWorkspace.maximized?"Restore":"Maximize"} title={chargerWorkspace.maximized?"Restore":"Maximize"} onClick={chargerWorkspace.toggle}>{chargerWorkspace.maximized?"❐":"⛶"}</button><button type="button" aria-label={t("Close")} onClick={close}>×</button></div></>:<><h2>{title}</h2><button type="button" aria-label={t("Close")} onClick={close}>×</button></>}</header><div className="iam-dialog-body">{children}</div></dialog>
}
export default function Catalog({roles,my,token,permissions,actorRoles}:{roles:boolean;my:boolean;token:string;permissions:string[];actorRoles:string[]}){
 const notifyMutation = useNotification(my)
 const t=translate(my)
 const [rows,load]=useState<Item[]>([]),[query,search]=useState(''),[filter,setFilter]=useState(''),[version,refresh]=useState(0)
 const [mode,show]=useState(''),[row,select]=useState<Item>(),[busy,wait]=useState(true),[error,fail]=useState(false)
 const [all,setAll]=useState<Item[]>([]),[before,initial]=useState<string[]>([]),[ids,set]=useState<string[]>([]),[term,find]=useState('')
 const [problem,setProblem]=useState('')
 const [dirty,change]=useState(false),[confirm,ask]=useState('')
 const endpoint=roles?'/roles':'/permissions'
 async function api(path:string,method='GET',body?:object){
  try {
 const r=await fetch('/api/v1'+path,{method,cache:'no-store',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
 const j=await r.json();if(!r.ok||!j.success)throw Error(String(r.status));notifyMutation.success(method, path, body); return j.data
  } catch (error) { notifyMutation.error(method); throw error }

 }
 useEffect(()=>{let active=true;wait(true);fail(false);api(endpoint).then(data=>{if(active)load(data)}).catch(()=>{if(active){load([]);fail(true)}}).finally(()=>{if(active)wait(false)});return()=>{active=false}},[version,token,roles])
 const moduleOf=(p:Item)=>p.module_code||p.permission_code.split('.')[0]
 const matches=(p:Item,q:string)=>[p.permission_code,p.description,p.action_code,p.module_code,p.role_code,p.role_name,my&&p.permission_code?permissionLabel(p.permission_code):''].join(' ').toLowerCase().includes(q.trim().toLowerCase())
 const modules=(data:Item[])=>Array.from(new Set(data.map(moduleOf))).sort()
 const system=t('System'),custom=t('Custom')
 const options=roles?[system,custom]:modules(rows)
 useEffect(()=>setFilter(''),[my])
 const visible=rows.filter(p=>matches(p,query)&&(!filter||(roles?(p.is_system_role?system:custom):moduleOf(p))===filter))
 const view=t('View'),edit=t('Edit role'),add=t('Add role'),matrix=t('Manage permissions'),cancel=t('Cancel'),save=t('Save'),placeholder=t('Search')
 const canEditDefinitions=actorRoles.includes('root_admin')&&permissions.includes('role.manage')
 const additions=ids.filter(id=>!before.includes(id)),removals=before.filter(id=>!ids.includes(id))
 const matrixChanged=additions.length>0||removals.length>0
 const note=error?<p role="alert">{t(problem==='409'?'The role changed or the code is already used. Refresh before retrying.':problem==='403'?'Access denied.':'Request failed. Refresh and try again.')}</p>:busy?<p role="status">{t('Loading…')}</p>:null
 function close(){if(!busy){if(mode==='matrix'?matrixChanged:dirty)ask('discard');else finish()}}
 function finish(){ask('');change(false);show('');fail(false)}
 async function run(fn:()=>Promise<void>){wait(true);fail(false);try{await fn()}catch(e){setProblem(e instanceof Error?e.message:'');fail(true)}finally{wait(false)}}
 async function open(p:Item,manage=false){
 select(p);find('');setAll([]);set([]);initial([])
 change(false)
 if(roles)await run(async()=>{const assigned:Item[]=await api('/roles/'+p.id+'/permissions');const list=assigned.map(x=>x.id);initial(list);set(list);setAll(manage?await api('/permissions'):assigned);show(manage?'matrix':'view')})
 else show('view')
 }
 function persist(data?:FormData){ask('');void run(async()=>{
 const path='/roles/'+row?.id
 if(mode==='matrix')await api(path+'/permissions','PATCH',{expected_ids:before,permission_ids:ids})
 else await api(mode==='add'?'/roles':path,mode==='add'?'POST':'PATCH',Object.fromEntries(data!))
 finish();refresh(x=>x+1)
 })}
 const desc=(p:Item)=>my?permissionLabel(p.permission_code):p.description||p.permission_code.replace(/[._]/g,' ')
 const name=t('Name'),users=t('Users'),perms=t('Permissions'),code=t('Code'),description=t('Description'),action=t('Action')
 const count=rows.filter(p=>p.is_system_role).length
 return <section className="iam-catalog">
 <div className="iam-stats">{(roles?[[t('Total roles'),rows.length],[system,count],[custom,rows.length-count]]:[[perms,rows.length],[t('Modules'),options.length]]).map(([k,n])=><article key={k}><span className="iam-stat-icon">{roles?<Shield/>:<LockKeyhole/>}</span><div><span>{k}</span><b>{n}</b></div></article>)}</div>
 <header><input type="search" aria-label={placeholder} placeholder={placeholder} value={query} onChange={e=>search(e.target.value)}/><select aria-label={t('Filter')} value={filter} onChange={e=>setFilter(e.target.value)}><option value="">{t('All')}</option>{options.map(x=><option key={x} value={x}>{my&&!roles?permissionLabel(x):x}</option>)}</select>
 <button disabled={busy} onClick={()=>refresh(x=>x+1)}><RefreshCw size={18}/>{t('Refresh')}</button>{roles&&canEditDefinitions&&<button className="iam-primary" disabled={busy} onClick={()=>{select(undefined);show('add')}}><Plus size={18}/>{add}</button>}</header>
 {!mode&&note}
 {!busy&&!visible.length&&<p>{t('No records')}</p>}
 {(roles?['']:modules(visible)).map(m=><section key={m}>{m&&<h3>{my?permissionLabel(m):m}</h3>}<div className="iam-table-wrap"><table><thead><tr>{(roles?[code,name,users,perms,action]:[code,description,action,view]).map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{visible.filter(p=>roles||moduleOf(p)===m).map(p=><tr key={p.id}>{(roles?[p.role_code,p.role_name,p.user_count,p.permission_count]:[p.permission_code,desc(p),my?permissionLabel(p.action_code||p.permission_code.split('.').slice(1).join('.')):p.action_code]).map((x,i)=><td key={i}>{x}</td>)}<td><div className="iam-actions"><button title={view} aria-label={view} disabled={busy} onClick={()=>open(p)}><Eye size={18}/></button>{roles&&p.can_manage_permissions&&<button title={matrix} aria-label={`${matrix}: ${p.role_name}`} disabled={busy} onClick={()=>open(p,true)}><ListChecks size={18}/></button>}</div></td></tr>)}</tbody></table></div></section>)}
 {mode&&<Modal close={close} title={mode==='add'?add:mode==='edit'?edit:mode==='matrix'?matrix:row?.role_name||row?.permission_code||view}>
 {note}
 {mode==='view'&&row&&<><p>{row.role_code||row.module_code} · {roles?(row.status==='active'?t('Active'):row.status==='inactive'?t('Inactive'):row.status):my?permissionLabel(row.action_code||''):row.action_code}</p><p>{roles?row.description:desc(row)}</p><h3>{roles?perms:t('Assigned roles')}</h3><p>{(roles?all.map(x=>x.permission_code):row.assigned_roles).join(', ')||'—'}</p>
 {roles&&<footer>{row.is_system_role===false&&row.role_code!=='root_admin'&&canEditDefinitions&&<button disabled={busy} onClick={()=>show('edit')}>{edit}</button>}{row.can_manage_permissions&&<button disabled={busy} onClick={()=>open(row,true)}>{matrix}</button>}{!row.can_manage_permissions&&<small>{t('Role permissions are protected')}</small>}</footer>}</>}
 {(mode==='edit'||mode==='add')&&<form onChange={()=>change(true)} onSubmit={e=>{e.preventDefault();persist(new FormData(e.currentTarget))}}>{mode==='add'&&<label>{code}<input name="role_code" pattern="[A-Za-z][A-Za-z0-9_]{1,49}" required maxLength={50}/></label>}<label>{name}<input name="role_name" defaultValue={row?.role_name} required maxLength={100}/></label><footer><button type="button" onClick={close}>{cancel}</button><button disabled={busy}>{save}</button></footer></form>}
 {mode==='matrix'&&<fieldset disabled={busy}><input type="search" aria-label={placeholder} placeholder={placeholder} value={term} onChange={e=>find(e.target.value)}/> {t('Selected')} {ids.length}
 {modules(all.filter(p=>matches(p,term))).map(m=>{
 const group=all.filter(p=>moduleOf(p)===m)
 function toggle(list:Item[],checked:boolean){change(true);const next=new Set(ids);for(const p of list)checked?next.add(p.id):next.delete(p.id);set([...next])}
 return <fieldset key={m}><legend><label><input type="checkbox" checked={group.every(p=>ids.includes(p.id))} onChange={e=>toggle(group,e.target.checked)}/>{my?permissionLabel(m):m} · {t('Select entire module')} ({group.length})</label></legend>{group.filter(p=>matches(p,term)).map(p=><label key={p.id}><input type="checkbox" checked={ids.includes(p.id)} onChange={e=>toggle([p],e.target.checked)}/>{p.permission_code} · {desc(p)}</label>)}</fieldset>})}
 <footer><button onClick={close}>{cancel}</button><button disabled={!matrixChanged||busy} onClick={()=>ask('save')}>{save}</button></footer></fieldset>}
 {confirm&&<Modal compact title={confirm==='save'?t('Replace permissions and revoke affected sessions?'):t('Discard changes?')} close={()=>ask('')}>{confirm==='save'&&<><h3>{row?.role_name}</h3><p>{t('Permissions to add')}: {additions.length} · {t('Permissions to remove')}: {removals.length}</p><p>{t('Users assigned to this role will need to sign in again.')}</p></>}<footer><button onClick={()=>ask('')}>{cancel}</button><button disabled={busy} onClick={()=>confirm==='save'?persist():finish()}>{t('Confirm')}</button></footer></Modal>}
 </Modal>}
 </section>
}
