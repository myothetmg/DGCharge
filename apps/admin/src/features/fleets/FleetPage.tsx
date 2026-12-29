import { useNotification } from '../../components/notifications/NotificationProvider'
import {useEffect,useState,type FormEvent} from 'react'
import {Plus,RefreshCw,Eye,Pencil,Users} from 'lucide-react'
import {Modal} from '../administration/Catalog'

type Fleet={
 id:string
 fleet_code:string
 company_name:string
 company_phone:string|null
 company_email:string|null
 company_address:string|null
 notes:string|null
 status:string
}

type Manager={
 id:string
 user_id:string
 full_name:string|null
 email:string
 assigned_at:string
 revoked_at:string|null
}

type Props={
 token:string
 permissions:string[]
 accountType:string
 my:boolean
}

export default function FleetPage({
 token,permissions,accountType,my
}:Props){

 const notifyMutation = useNotification(my)
 const t=(en:string,mm:string)=>my?mm:en
 const staff=accountType==='application_user'
 const can=(p:string)=>permissions.includes(p)
 const manage=can('fleet.manager_manage')

 const [rows,setRows]=useState<Fleet[]>([])
 const [managers,setManagers]=useState<Manager[]>([])
 const [selected,setSelected]=useState<Fleet>()
 const [search,setSearch]=useState('')
 const [status,setStatus]=useState('')
 const [page,setPage]=useState(1)
 const [total,setTotal]=useState(0)
 const [revision,refresh]=useState(0)
 const [mode,setMode]=useState('')
 const [busy,setBusy]=useState(false)
 const [loading,setLoading]=useState(false)
 const [error,setError]=useState('')
 const [managerMode,setManagerMode]=useState('')
 const [revokeTarget,setRevokeTarget]=useState<Manager>()

 async function api<T>(
  path:string,
  method='GET',
  body?:object
 ):Promise<T>{
  try {
  const response=await fetch('/api/v1'+path,{
   method,
   cache:'no-store',
   headers:{
    Authorization:'Bearer '+token,
    'Content-Type':'application/json'
   },
   body:body===undefined?undefined:JSON.stringify(body)
  })

  const result=await response.json()

  if(!response.ok||!result.success)
   throw new Error(String(response.status))

  notifyMutation.success(method, path, body); return result.data as T
  } catch (error) { notifyMutation.error(method); throw error }

 }

 useEffect(()=>{
  let live=true
  setLoading(true)
  setError('')

  const q=new URLSearchParams({
   page:String(page),
   limit:'20',
   search,
   status
  })

  api<{items:Fleet[],total:number}>('/fleets?'+q)
   .then(data=>{
    if(live){
     setRows(data.items)
     setTotal(data.total)
    }
   })
   .catch(()=>{
    if(live){
     setRows([])
     setTotal(0)
     setError(t('Unable to load fleets.','ယာဉ်အုပ်စုများ ရယူ၍မရပါ။'))
    }
   })
   .finally(()=>{if(live)setLoading(false)})

  return()=>{live=false}
 },[token,page,search,status,revision,my])

 async function run(fn:()=>Promise<void>){
  if(busy)return
  setBusy(true)
  setError('')
  try{
   await fn()
  }catch(e){
   const code=e instanceof Error?e.message:''
   setError(
    code==='403'?t('Access denied.','လုပ်ပိုင်ခွင့်မရှိပါ။'):
    code==='409'?t('Duplicate or conflicting record.','အချက်အလက် ထပ်နေပါသည်။'):
    t('Request failed. Check the values and permissions.','လုပ်ဆောင်မှု မအောင်မြင်ပါ။')
   )
  }finally{
   setBusy(false)
  }
 }

 async function openFleet(id:string,next:string){
  const fleet=await api<Fleet>('/fleets/'+id)

  const accounts=next==='managers'&&manage
   ?await api<Manager[]>('/fleets/'+id+'/managers')
   :[]

  setSelected(fleet)
  setManagers(accounts)
  setManagerMode('')
  setMode(next)
 }

 async function reloadManagers(id:string){
  setManagers(await api<Manager[]>(
   '/fleets/'+id+'/managers'
  ))
 }

 function close(){
  if(busy)return
  setMode('')
  setManagerMode('')
  setRevokeTarget(undefined)
  setError('')
 }

 function saveFleet(e:FormEvent<HTMLFormElement>){
  e.preventDefault()

  const data=new FormData(e.currentTarget)
  const v=(k:string)=>String(data.get(k)||'').trim()

  const body={
   ...(mode==='add'?{fleet_code:v('fleet_code')}:{}),
   company_name:v('company_name'),
   company_phone:v('company_phone')||null,
   company_email:v('company_email')||null,
   company_address:v('company_address')||null,
   notes:v('notes')||null
  }

  void run(async()=>{
   await api<Fleet>(
    mode==='add'?'/fleets':'/fleets/'+selected!.id,
    mode==='add'?'POST':'PATCH',
    body
   )
   refresh(x=>x+1)
   setSelected(undefined)
   setMode('')
  })
 }

 function saveManager(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  if(!selected||!manage)return

  const form=e.currentTarget
  const data=new FormData(form)
  const v=(k:string)=>String(data.get(k)||'').trim()
  const id=selected.id

  void run(async()=>{
   if(managerMode==='create'){
    await api('/fleets/'+id+'/managers/accounts','POST',{
     full_name:v('full_name'),
     email:v('email'),
     initial_password:String(data.get('initial_password')||'')
    })
   }else{
    await api('/fleets/'+id+'/managers','POST',{
     user_id:v('user_id')
    })
   }

   form.reset()
   setManagerMode('')
   await reloadManagers(id)
  })
 }

 function revokeManager(){
  if(!selected||!revokeTarget||!manage)return
  const id=selected.id
  const assignment=revokeTarget.id

  void run(async()=>{
   await api(
    '/fleets/'+id+'/managers/'+assignment,
    'DELETE'
   )
   setRevokeTarget(undefined)
   await reloadManagers(id)
  })
 }

 const note=error
  ?<p role="alert">{error}</p>
  :busy||loading
   ?<p role="status">{t('Loading...','ရယူနေပါသည်...')}</p>
   :null

 const fields=[
  [t('Fleet code','ယာဉ်အုပ်စုကုဒ်'),selected?.fleet_code],
  [t('Company name','ကုမ္ပဏီအမည်'),selected?.company_name],
  [t('Phone','ဖုန်းနံပါတ်'),selected?.company_phone],
  [t('Email','အီးမေးလ်'),selected?.company_email],
  [t('Address','လိပ်စာ'),selected?.company_address],
  [t('Notes','မှတ်ချက်'),selected?.notes],
  [t('Status','အခြေအနေ'),selected?.status]
 ]

 return <section className="iam-catalog">

  <div className="iam-stats">
   <article>
    <span className="iam-stat-icon"><Users/></span>
    <div>
     <span>{t('Matching fleets','ကိုက်ညီသော ယာဉ်အုပ်စုများ')}</span>
     <b>{total}</b>
    </div>
   </article>
  </div>

  <header>
   <input
    type="search"
    aria-label={t('Search fleets','ယာဉ်အုပ်စုရှာရန်')}
    placeholder={t('Search fleet code or company','ယာဉ်အုပ်စုရှာရန်')}
    value={search}
    onChange={e=>{
     setSearch(e.target.value)
     setPage(1)
    }}
   />

   <select
    aria-label={t('Status','အခြေအနေ')}
    value={status}
    onChange={e=>{
     setStatus(e.target.value)
     setPage(1)
    }}>
    <option value="">{t('All statuses','အားလုံး')}</option>
    <option value="active">{t('Active','အသုံးပြုနေသည်')}</option>
    <option value="inactive">{t('Inactive','အသုံးမပြုသေးပါ')}</option>
   </select>

   <button disabled={busy} onClick={()=>refresh(x=>x+1)}>
    <RefreshCw size={18}/>{t('Refresh','ပြန်လည်ရယူရန်')}
   </button>

   {staff&&can('fleet.create')&&
    <button className="iam-primary" disabled={busy}
     onClick={()=>{
      setSelected(undefined)
      setError('')
      setMode('add')
     }}>
     <Plus size={18}/>{t('Add fleet','ယာဉ်အုပ်စုထည့်ရန်')}
    </button>
   }
  </header>

  {!mode&&note}

  <div className="iam-table-wrap">
   <table>
    <thead><tr>
     {[
      'No.',
      t('Fleet code','ယာဉ်အုပ်စုကုဒ်'),
      t('Company','ကုမ္ပဏီ'),
      t('Phone','ဖုန်း'),
      t('Status','အခြေအနေ'),
      t('Actions','လုပ်ဆောင်ချက်များ')
     ].map(x=><th key={x}>{x}</th>)}
    </tr></thead>

    <tbody>
     {rows.map((f,i)=><tr key={f.id}>
      <td>{20*(page-1)+i+1}</td>
      <td>{f.fleet_code}</td>
      <td>{f.company_name}</td>
      <td>{f.company_phone||'—'}</td>
      <td><span className={'user-state '+f.status}>
       {f.status}
      </span></td>
      <td><div className="iam-actions">

       <button disabled={busy}
        title="View fleet" aria-label="View fleet"
        onClick={()=>run(()=>openFleet(f.id,'view'))}>
        <Eye size={18}/>
       </button>

       {can('fleet.update')&&
        <button disabled={busy}
         title="Edit fleet" aria-label="Edit fleet"
         onClick={()=>run(()=>openFleet(f.id,'edit'))}>
         <Pencil size={18}/>
        </button>
       }

       {manage&&
        <button disabled={busy}
         title="Fleet managers" aria-label="Fleet managers"
         onClick={()=>run(()=>openFleet(f.id,'managers'))}>
         <Users size={18}/>
        </button>
       }

      </div></td>
     </tr>)}
    </tbody>
   </table>
  </div>

  {!rows.length&&!loading&&
   <p>{t('No fleets found.','ယာဉ်အုပ်စု မတွေ့ပါ။')}</p>
  }

  <footer className="iam-pagination">
   <span>{t('Total','စုစုပေါင်း')}: {total}</span>
   <button disabled={page<=1||loading}
    onClick={()=>setPage(x=>x-1)}>←</button>
   {page} / {Math.max(1,Math.ceil(total/20))}
   <button disabled={page*20>=total||loading}
    onClick={()=>setPage(x=>x+1)}>→</button>
  </footer>

  {mode&&<Modal
   title={
    mode==='add'?t('Add fleet','ယာဉ်အုပ်စုထည့်ရန်'):
    mode==='edit'?t('Edit fleet','ယာဉ်အုပ်စုပြင်ဆင်ရန်'):
    mode==='managers'?t('Fleet managers','ယာဉ်အုပ်စုမန်နေဂျာများ'):
    t('Fleet details','ယာဉ်အုပ်စုအချက်အလက်')
   }
   close={close}>

   {note}

   {mode==='view'&&selected&&<>
    <div className="iam-profile-grid">
     {fields.map(([k,v])=>
      <div key={k}><span>{k}</span><strong>{v||'—'}</strong></div>
     )}
    </div>

    {manage&&<footer>
     <button disabled={busy}
      onClick={()=>run(()=>openFleet(selected.id,'managers'))}>
      {t('Fleet managers','ယာဉ်အုပ်စုမန်နေဂျာများ')}
     </button>
    </footer>}
   </>}

   {(mode==='add'||mode==='edit')&&
    <form className="iam-user-form" onSubmit={saveFleet}>
     <fieldset disabled={busy}>

      <label>{t('Fleet code','ယာဉ်အုပ်စုကုဒ်')}
       <input name="fleet_code" required
        maxLength={50}
        pattern="[A-Za-z0-9][A-Za-z0-9_-]*"
        readOnly={mode==='edit'}
        defaultValue={selected?.fleet_code}/>
      </label>

      <label>{t('Company name','ကုမ္ပဏီအမည်')}
       <input name="company_name" required maxLength={200}
        defaultValue={selected?.company_name}/>
      </label>

      <label>{t('Phone','ဖုန်းနံပါတ်')}
       <input name="company_phone" maxLength={30}
        defaultValue={selected?.company_phone||''}/>
      </label>

      <label>{t('Email','အီးမေးလ်')}
       <input name="company_email" type="email" maxLength={255}
        defaultValue={selected?.company_email||''}/>
      </label>

      <label>{t('Address','လိပ်စာ')}
       <textarea name="company_address" maxLength={2000}
        defaultValue={selected?.company_address||''}/>
      </label>

      <label>{t('Notes','မှတ်ချက်')}
       <textarea name="notes" maxLength={2000}
        defaultValue={selected?.notes||''}/>
      </label>

      <footer>
       <button type="button" onClick={close}>
        {t('Cancel','ပယ်ဖျက်ရန်')}
       </button>
       <button type="submit">{t('Save','သိမ်းဆည်းရန်')}</button>
      </footer>

     </fieldset>
    </form>
   }

   {mode==='managers'&&selected&&manage&&<>

    <h3>{selected.company_name}</h3>

    <header>
     <button disabled={busy}
      onClick={()=>setManagerMode('create')}>
      {t('Create manager account','မန်နေဂျာအကောင့်ဖန်တီးရန်')}
     </button>
     <button disabled={busy}
      onClick={()=>setManagerMode('assign')}>
      {t('Assign existing manager','ရှိပြီးသားမန်နေဂျာ ခန့်အပ်ရန်')}
     </button>
    </header>

    {managerMode&&
     <form key={managerMode} className="iam-user-form"
      onSubmit={saveManager}>
      <fieldset disabled={busy}>

       {managerMode==='create'?<>
        <label>{t('Full name','အမည်')}
         <input name="full_name" required maxLength={200}/>
        </label>

        <label>{t('Email','အီးမေးလ်')}
         <input name="email" type="email" required maxLength={255}/>
        </label>

        <label>{t('Initial password','ကနဦးစကားဝှက်')}
         <input name="initial_password" type="password"
          autoComplete="new-password"
          minLength={12} maxLength={1024} required/>
        </label>
       </>:<label>Manager account UUID
        <input name="user_id" required
         pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"/>
       </label>}

       <footer>
        <button type="button" onClick={()=>setManagerMode('')}>
         {t('Cancel','ပယ်ဖျက်ရန်')}
        </button>
        <button type="submit">{t('Save','သိမ်းဆည်းရန်')}</button>
       </footer>

      </fieldset>
     </form>
    }

    <div className="iam-table-wrap">
     <table>
      <thead><tr>
       <th>{t('Name','အမည်')}</th>
       <th>Email</th>
       <th>{t('Assignment','တာဝန်ပေးအပ်မှု')}</th>
       <th>{t('Actions','လုပ်ဆောင်ချက်များ')}</th>
      </tr></thead>

      <tbody>
       {managers.map(m=><tr key={m.id}>
        <td>{m.full_name||'—'}</td>
        <td>{m.email}<br/><small>{m.user_id}</small></td>
        <td>{m.revoked_at?'Revoked':'Assigned'}</td>
        <td>{!m.revoked_at&&
         <button disabled={busy}
          onClick={()=>setRevokeTarget(m)}>
          {t('Revoke assignment','တာဝန်ရုပ်သိမ်းရန်')}
         </button>
        }</td>
       </tr>)}
      </tbody>
     </table>
    </div>

    {!managers.length&&<p>{t('No manager assignments.','မန်နေဂျာ မခန့်အပ်ရသေးပါ။')}</p>}

    {revokeTarget&&<Modal compact
     title={t('Revoke manager assignment?','မန်နေဂျာတာဝန် ရုပ်သိမ်းမည်လား။')}
     close={()=>{if(!busy)setRevokeTarget(undefined)}}>
     <p>{revokeTarget.full_name||revokeTarget.email}</p>
     <p>{t('The manager account will not be deleted.','မန်နေဂျာအကောင့်ကို ဖျက်မည်မဟုတ်ပါ။')}</p>
     {error&&<p role="alert">{error}</p>}
     <footer>
      <button disabled={busy} onClick={()=>setRevokeTarget(undefined)}>
       {t('Cancel','ပယ်ဖျက်ရန်')}
      </button>
      <button disabled={busy} onClick={revokeManager}>
       {t('Confirm','အတည်ပြုရန်')}
      </button>
     </footer>
    </Modal>}

   </>}

  </Modal>}

 </section>
}