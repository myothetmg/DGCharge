import {useEffect,useState} from 'react'
import {Modal} from '../administration/Catalog'
import ChargerConfigurationForm,{type EditSnapshot} from './ChargerConfigurationForm'

type Props={
 token:string
 my:boolean
 chargerId:string
 station:{id:string;station_code:string;station_name:string}
 permissions:string[]
 close:()=>void
 saved:()=>void
}

export default function EditChargerLoader(p:Props){
 const [data,setData]=useState<EditSnapshot>()
 const [error,setError]=useState('')
 const [revision,setRevision]=useState(0)
 const t=(en:string,mm:string)=>p.my?mm:en

 useEffect(()=>{
  const controller=new AbortController()
  let live=true
  setData(undefined)
  setError('')

  async function load(){
   const r=await fetch(
    '/api/v1/chargers/'+encodeURIComponent(p.chargerId)+'/configure',
    {
     headers:{Authorization:'Bearer '+p.token,Accept:'application/json'},
     credentials:'same-origin',
     cache:'no-store',
     signal:controller.signal
    }
   )
   const j=await r.json()
   if(!r.ok||j.success===false)throw Error(String(r.status))
   const d=j.data??j

   if(d.id!==p.chargerId||
      d.station_id!==p.station.id||
      !/^[a-f0-9]{64}$/.test(d.configuration_hash)||
      !Array.isArray(d.evses)){
    throw Error('Invalid configuration response')
   }

   if(live)setData(d)
  }

  load().catch(e=>{
   if(live)setError(String(e.message))
  })

  return ()=>{
   live=false
   controller.abort()
  }
 },[p.token,p.chargerId,p.station.id,revision])

 if(data)return <ChargerConfigurationForm
  token={p.token}
  my={p.my}
  stations={[p.station]}
  close={p.close}
  saved={p.saved}
  edit={data}
  permissions={p.permissions}
 />

 return <Modal title={t('Edit Charger','အားသွင်းစက် ပြင်ရန်')} close={p.close}>
  {error?<p role="alert">{t('Unable to load configuration.','အချက်အလက် ရယူ၍မရပါ။')} ({error})</p>:
   <p role="status">{t('Loading configuration...','အချက်အလက် ရယူနေသည်...')}</p>}
  <footer>
   <button type="button" onClick={p.close}>{t('Cancel','ပယ်ဖျက်ရန်')}</button>
   {error&&<button type="button" onClick={()=>setRevision(v=>v+1)}>{t('Retry','ထပ်မံကြိုးစားရန်')}</button>}
  </footer>
 </Modal>
}