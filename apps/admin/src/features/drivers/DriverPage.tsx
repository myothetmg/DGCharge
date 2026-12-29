import { useNotification } from '../../components/notifications/NotificationProvider'
import {useEffect,useState,type FormEvent} from 'react'
import {Plus,RefreshCw,Eye,Pencil,Users,UserRound,Truck} from 'lucide-react'
import {Modal} from '../administration/Catalog'

type Driver={
 id:string
 user_id:string
 driver_type:'individual'|'fleet'
 driver_status:string
 phone:string
 phone_verified_at:string|null
 full_name:string
 registered_at:string|null
}

type Fleet={
 id:string
 fleet_code:string
 company_name:string
}

type Props={
 token:string
 permissions:string[]
 accountType:string
 my:boolean
}

type DriverList={
 items:Driver[]
 page:number
 limit:number
}

export default function DriverPage({
 token,permissions,accountType,my
}:Props){

 const notifyMutation = useNotification(my)
 const t=(en:string,mm:string)=>my?mm:en
 const staff=accountType==='application_user'
 const manager=accountType==='fleet_manager'
 const can=(p:string)=>permissions.includes(p)

 const [type,setType]=useState<'individual'|'fleet'>(
  staff?'individual':'fleet'
 )

 const [fleets,setFleets]=useState<Fleet[]>([])
 const [fleetId,setFleetId]=useState('')
 const [fleetLoading,setFleetLoading]=useState(false)
 const [fleetError,setFleetError]=useState(false)

 const [rows,setRows]=useState<Driver[]>([])
 const [selected,setSelected]=useState<Driver>()
 const [search,setSearch]=useState('')
 const [page,setPage]=useState(1)
 const [hasNext,setHasNext]=useState(false)
 const [revision,refresh]=useState(0)
 const [mode,setMode]=useState('')
 const [busy,setBusy]=useState(false)
 const [loading,setLoading]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')

 const limit=20

 const base=type==='individual'
  ?'/drivers/individual'
  :fleetId?'/fleets/'+fleetId+'/drivers':''

 const permitted=can('driver.view')&&(
  type==='individual'?staff:staff||manager
 )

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
  if(type!=='fleet'||!permitted||!can('fleet.view'))return

  let live=true

  setFleetLoading(true)
  setFleetError(false)

  async function getFleets(){
   const all:Fleet[]=[]
   const seen=new Set<string>()

   for(let p=1;p<=100;p++){

    const result=await api<{
     items:Fleet[]
     total?:number
    }>('/fleets?page='+p+'&limit=100')

    if(!Array.isArray(result.items))
     throw new Error('INVALID_FLEET_RESPONSE')

    for(const f of result.items){
     if(!seen.has(f.id)){
      seen.add(f.id)
      all.push(f)
     }
    }

    if(result.items.length<100||
       (typeof result.total==='number'&&all.length>=result.total))
     return all
   }

   throw new Error('FLEET_LIST_LIMIT')
  }

  getFleets()
   .then(data=>{
    if(live){
     setFleets(data)
     setFleetId(current=>
      data.some(f=>f.id===current)
       ?current
       :data.length===1?data[0].id:''
     )
    }
   })
   .catch(()=>{
    if(live){
     setFleetError(true)
     setFleets([])
     setFleetId('')
    }
   })
   .finally(()=>{
    if(live)setFleetLoading(false)
   })

  return()=>{live=false}

 },[token,type,revision])

 useEffect(()=>{

  if(!base||!permitted){
   setRows([])
   setHasNext(false)
   setLoading(false)
   return
  }

  let live=true

  setLoading(true)
  setError('')
  setRows([])
  setHasNext(false)

  const q=new URLSearchParams({
   page:String(page),
   limit:String(limit),
   search
  })

  async function getDrivers(){

   const data=await api<DriverList>(base+'?'+q)

   if(!Array.isArray(data.items))
    throw new Error('INVALID_DRIVER_RESPONSE')

   let next=false

   if(data.items.length===limit){

    const nextQuery=new URLSearchParams(q)
    nextQuery.set('page',String(page+1))

    const nextData=await api<DriverList>(
     base+'?'+nextQuery
    )

    next=nextData.items.length>0
   }

   return {items:data.items,next}
  }

  getDrivers()
   .then(data=>{
    if(live){
     setRows(data.items)
     setHasNext(data.next)
    }
   })
   .catch(()=>{
    if(live){
     setRows([])
     setHasNext(false)
     setError(t(
      'Unable to load drivers.',
      'ယာဉ်မောင်းစာရင်း ရယူ၍မရပါ။'
     ))
    }
   })
   .finally(()=>{
    if(live)setLoading(false)
   })

  return()=>{live=false}

 },[token,base,page,search,revision,my,permitted])

 async function run(fn:()=>Promise<void>){

  if(busy)return

  setBusy(true)
  setError('')
  setNotice('')

  try{
   await fn()
  }catch(e){

   const code=e instanceof Error?e.message:''

   setError(
    code==='403'
     ?t('Access denied.','လုပ်ပိုင်ခွင့်မရှိပါ။')
     :code==='409'
      ?t('Phone already registered or duplicate account.',
         'ဖုန်းနံပါတ် သို့မဟုတ် အကောင့် ရှိပြီးသားဖြစ်ပါသည်။')
      :code==='400'
       ?t('Invalid driver details.',
          'ယာဉ်မောင်းအချက်အလက် မမှန်ကန်ပါ။')
       :t('Request failed.','လုပ်ဆောင်မှု မအောင်မြင်ပါ။')
   )

  }finally{
   setBusy(false)
  }
 }

 function changeType(next:'individual'|'fleet'){

  if(busy||mode)return
  if(next==='individual'&&!staff)return

  setType(next)
  setRows([])
  setPage(1)
  setSearch('')
  setSelected(undefined)
  setHasNext(false)
  setError('')
  setNotice('')
 }

 async function inspect(id:string,next:string){

  if(!base||!permitted)return

  const data=await api<Driver>(base+'/'+id)

  setSelected(data)
  setMode(next)
 }

 function close(){

  if(busy)return

  setMode('')
  setSelected(undefined)
  setError('')
 }

 function normalizePhone(value:string){

  return value.trim()
   .replace(/[ -]/g,'')
   .replace(/^09/,'+959')
   .replace(/^959/,'+959')
 }

 function save(e:FormEvent<HTMLFormElement>){

  e.preventDefault()

  if(!base||!permitted)return

  const data=new FormData(e.currentTarget)
  const full_name=String(data.get('full_name')||'').trim()

  if(!full_name||full_name.length>200){

   setError(t(
    'Full name is required.',
    'အမည် ဖြည့်သွင်းရန် လိုအပ်ပါသည်။'
   ))

   return
  }

  if(mode==='add'){

   if(!can('driver.create'))return

   const phone=normalizePhone(
    String(data.get('phone')||'')
   )

   if(!/^\+959[0-9]{7,9}$/.test(phone)){

    setError(t(
     'Enter a valid Myanmar mobile number.',
     'မှန်ကန်သော မြန်မာဖုန်းနံပါတ် ထည့်ပါ။'
    ))

    return
   }

   void run(async()=>{

    await api<Driver>(
     base,'POST',{full_name,phone}
    )

    setSelected(undefined)
    setMode('')
    setNotice(t(
     'Driver account created. Activation is required.',
     'ယာဉ်မောင်းအကောင့် ဖန်တီးပြီးပါပြီ။ အသက်သွင်းရန် လိုအပ်ပါသည်။'
    ))

    refresh(x=>x+1)
   })

  }else if(mode==='edit'&&selected){

   if(!can('driver.update'))return

   const id=selected.id

   void run(async()=>{

    await api<Driver>(
     base+'/'+id,'PATCH',{full_name}
    )

    setSelected(undefined)
    setMode('')
    setNotice(t('Profile updated.','အချက်အလက် ပြင်ဆင်ပြီးပါပြီ။'))

    refresh(x=>x+1)
   })
  }
 }

 const state=(s:string)=>({
  active:t('Active','အသုံးပြုနေသည်'),
  inactive:t('Inactive','အသက်မသွင်းရသေးပါ'),
  suspended:t('Suspended','ဆိုင်းငံ့ထားသည်')
 } as Record<string,string>)[s]||s

 const date=(value:string|null|undefined)=>{

  if(!value)return '—'

  const parsed=new Date(value)

  return Number.isNaN(parsed.getTime())
   ?value
   :parsed.toLocaleString(my?'my-MM':'en-GB')
 }

 const note=error
  ?<p role="alert">{error}</p>
  :busy||loading
   ?<p role="status">{t('Loading...','ရယူနေပါသည်...')}</p>
   :null

 const fields=[
  [t('Full name','အမည်'),selected?.full_name],
  [t('Phone number','ဖုန်းနံပါတ်'),selected?.phone],
  [t('Driver type','ယာဉ်မောင်းအမျိုးအစား'),
   selected?.driver_type==='individual'
    ?t('Individual Driver','ကိုယ်ပိုင်ယာဉ်မောင်း')
    :t('Fleet Driver','ကုမ္ပဏီယာဉ်မောင်း')],
  [t('Status','အခြေအနေ'),state(selected?.driver_status||'')],
  [t('Phone verification','ဖုန်းအတည်ပြုမှု'),
   selected?.phone_verified_at
    ?t('Verified','အတည်ပြုပြီး')
    :t('Not verified','အတည်မပြုရသေးပါ')],
  [t('Registered at','စာရင်းသွင်းသည့်ရက်'),
   date(selected?.registered_at)],
  ['Driver ID',selected?.id],
  ['Account ID',selected?.user_id]
 ]

 if(!staff&&!manager)
  return <section className="dg-admin-card">
   {t('Access denied.','လုပ်ပိုင်ခွင့်မရှိပါ။')}
  </section>

 return <section className="iam-catalog">

  <header className="iam-profile-tabs">

   {staff&&<button
    disabled={busy||!!mode}
    aria-pressed={type==='individual'}
    onClick={()=>changeType('individual')}>
    <UserRound size={18}/>
    {t('Individual Drivers','ကိုယ်ပိုင်ယာဉ်မောင်းများ')}
   </button>}

   <button
    disabled={busy||!!mode}
    aria-pressed={type==='fleet'}
    onClick={()=>changeType('fleet')}>
    <Truck size={18}/>
    {t('Fleet Drivers','ကုမ္ပဏီယာဉ်မောင်းများ')}
   </button>

  </header>

  {type==='fleet'&&<section className="dg-admin-card">

   <label>
    {t('Select fleet','ယာဉ်အုပ်စု ရွေးချယ်ရန်')}

    <select
     aria-label={t('Select fleet','ယာဉ်အုပ်စု ရွေးချယ်ရန်')}
     disabled={fleetLoading||busy||!!mode}
     value={fleetId}
     onChange={e=>{
      setFleetId(e.target.value)
      setPage(1)
      setRows([])
      setSearch('')
      setHasNext(false)
     }}>

     <option value="">
      {fleetLoading
       ?t('Loading fleets...','ယာဉ်အုပ်စုများ ရယူနေပါသည်...')
       :t('Choose a fleet','ယာဉ်အုပ်စု ရွေးပါ')}
     </option>

     {fleets.map(f=><option key={f.id} value={f.id}>
      {f.fleet_code} — {f.company_name}
     </option>)}

    </select>
   </label>

   {!can('fleet.view')&&
    <p role="alert">fleet.view permission required.</p>}

   {fleetError&&<p role="alert">
    {t('Unable to load fleets.','ယာဉ်အုပ်စုစာရင်း ရယူ၍မရပါ။')}
   </p>}

  </section>}

  <div className="iam-stats">
   <article>
    <span className="iam-stat-icon"><Users/></span>
    <div>
     <span>{t('Drivers on this page','ယခုစာမျက်နှာရှိ ယာဉ်မောင်းများ')}</span>
     <b>{rows.length}</b>
    </div>
   </article>
  </div>

  <header>

   <input
    type="search"
    maxLength={200}
    aria-label={t('Search drivers','ယာဉ်မောင်းရှာရန်')}
    placeholder={t('Search name or phone','အမည် သို့မဟုတ် ဖုန်းနံပါတ်')}
    disabled={!base||busy||!!mode}
    value={search}
    onChange={e=>{
     setSearch(e.target.value)
     setPage(1)
    }}/>

   <button disabled={busy||!!mode}
    onClick={()=>refresh(x=>x+1)}>
    <RefreshCw size={18}/>
    {t('Refresh','ပြန်လည်ရယူရန်')}
   </button>

   {permitted&&can('driver.create')&&
    <button className="iam-primary"
     disabled={!base||busy||!!mode}
     onClick={()=>{
      setSelected(undefined)
      setError('')
      setNotice('')
      setMode('add')
     }}>
     <Plus size={18}/>
     {t('Add driver','ယာဉ်မောင်းထည့်ရန်')}
    </button>}

  </header>

  {!mode&&note}
  {!mode&&notice&&<p role="status">{notice}</p>}

  <div className="iam-table-wrap">
   <table>
    <thead>
     <tr>
      {[
       'No.',
       t('Full name','အမည်'),
       t('Phone','ဖုန်းနံပါတ်'),
       t('Status','အခြေအနေ'),
       t('Phone verification','ဖုန်းအတည်ပြုမှု'),
       t('Actions','လုပ်ဆောင်ချက်များ')
      ].map(x=><th key={x}>{x}</th>)}
     </tr>
    </thead>

    <tbody>

     {rows.map((d,i)=><tr key={d.id}>

      <td>{limit*(page-1)+i+1}</td>
      <td>{d.full_name}</td>
      <td>{d.phone}</td>

      <td>
       <span className={'user-state '+d.driver_status}>
        {state(d.driver_status)}
       </span>
      </td>

      <td>
       {d.phone_verified_at
        ?t('Verified','အတည်ပြုပြီး')
        :t('Not verified','အတည်မပြုရသေးပါ')}
      </td>

      <td>
       <div className="iam-actions">

        <button disabled={busy||loading||!!mode}
         title={t('View driver','ကြည့်ရန်')}
         aria-label={t('View driver','ကြည့်ရန်')}
         onClick={()=>run(()=>inspect(d.id,'view'))}>
         <Eye size={18}/>
        </button>

        {can('driver.update')&&
         <button disabled={busy||loading||!!mode}
          title={t('Edit driver','ပြင်ဆင်ရန်')}
          aria-label={t('Edit driver','ပြင်ဆင်ရန်')}
          onClick={()=>run(()=>inspect(d.id,'edit'))}>
          <Pencil size={18}/>
         </button>}

       </div>
      </td>

     </tr>)}

    </tbody>
   </table>
  </div>

  {!rows.length&&!loading&&!error&&<p>
   {!base
    ?t('Select a fleet to view drivers.',
       'ယာဉ်မောင်းများ ကြည့်ရန် ယာဉ်အုပ်စုရွေးပါ။')
    :t('No drivers found.','ယာဉ်မောင်း မတွေ့ပါ။')}
  </p>}

  <footer className="iam-pagination">

   <button disabled={page<=1||loading||busy||!!mode}
    aria-label="Previous page"
    onClick={()=>setPage(x=>x-1)}>←</button>

   {t('Page','စာမျက်နှာ')} {page}

   <button disabled={!hasNext||loading||busy||!!mode}
    aria-label="Next page"
    onClick={()=>setPage(x=>x+1)}>→</button>

  </footer>

  {mode&&<Modal
   title={
    mode==='add'?t('Add driver','ယာဉ်မောင်းထည့်ရန်'):
    mode==='edit'?t('Edit driver','ယာဉ်မောင်းပြင်ဆင်ရန်'):
    t('Driver details','ယာဉ်မောင်းအချက်အလက်')
   }
   close={close}>

   {note}


   {mode==='view'&&selected&&<>

    <div className="iam-profile-grid">
     {fields.map(([k,v])=><div key={k}>
      <span>{k}</span>
      <strong>{v||'—'}</strong>
     </div>)}
    </div>

    {can('driver.update')&&<footer>
     <button disabled={busy}
      onClick={()=>{
       setNotice('')
       setMode('edit')
      }}>
      {t('Edit profile','အချက်အလက်ပြင်ဆင်ရန်')}
     </button>
    </footer>}

   </>}

   {(mode==='add'||mode==='edit')&&

    <form className="iam-user-form" onSubmit={save}>
     <fieldset disabled={busy}>

      {type==='fleet'&&<p>
       {t('Fleet','ယာဉ်အုပ်စု')}: {
        fleets.find(f=>f.id===fleetId)?.company_name||fleetId
       }
      </p>}

      <label>{t('Full name','အမည်')}
       <input
        name="full_name"
        required
        maxLength={200}
        defaultValue={selected?.full_name||''}/>
      </label>

      <label>{t('Phone number','ဖုန်းနံပါတ်')}
       <input
        name="phone"
        type="tel"
        required
        maxLength={30}
        placeholder="09xxxxxxxxx"
        readOnly={mode==='edit'}
        defaultValue={selected?.phone||''}/>
      </label>

      {mode==='add'&&<p>
       {t(
        'The account will remain inactive until activation is completed.',
        'အသက်သွင်းမှု မပြီးမချင်း အကောင့်ကို အသုံးပြု၍မရပါ။'
       )}
      </p>}

      <footer>

       <button type="button" onClick={close}>
        {t('Cancel','ပယ်ဖျက်ရန်')}
       </button>

       <button type="submit">
        {mode==='add'
         ?t('Create driver','ယာဉ်မောင်းဖန်တီးရန်')
         :t('Save','သိမ်းဆည်းရန်')}
       </button>

      </footer>

     </fieldset>
    </form>
   }

  </Modal>}

 </section>
}