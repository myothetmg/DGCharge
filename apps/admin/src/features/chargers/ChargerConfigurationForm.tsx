import ChargerRegistrationSuccess from './ChargerRegistrationSuccess';
// DGCHARGE_EXPLICIT_SAVE_V1
import {useState,useRef,type FormEvent} from 'react'
import {Settings,Network,ChevronDown,ChevronUp,Trash2,Zap} from 'lucide-react'
import {Modal} from '../administration/Catalog'
import {useNotification} from '../../components/notifications/NotificationProvider'
import './charger-configuration.css'
type Port={id?:string;key:number;number:string;port:string;ocpp:string;type:string;powerType:string;power:string}
type Evse={id?:string;key:number;number:string;ports:Port[]}
export type EditSnapshot={
 id:string
 station_id:string
 charger_code:string
 charger_name:string
 vendor:string|null
 model:string|null
 serial_number:string|null
 installed_at:string|null
 max_power_kw:string|number
 manual_status:string
 ocpp_version:string
 ocpp_identity:string|null
 connection_status:string|null
 configuration_hash:string
 mapping_complete:boolean
 evses:{
  id:string
  evse_number:number
  connectors:{
   id:string
   connector_number:number
   evse_connector_number:number
   ocpp_connector_id:number|null
   connector_type:string
   power_type:string
   max_power_kw:number|string
  }[]
 }[]
}
type Props={edit?:EditSnapshot;permissions?:string[];token:string;my:boolean;stations:{id:string;station_code:string;station_name:string}[];close:()=>void;saved:()=>void}
export default function ChargerConfigurationForm({token,my,stations,close,saved,edit,permissions=[]}:Props){
 const t=(en:string,mm:string)=>my?mm:en
 const notify=useNotification(my)
 const seq=useRef(3),lock=useRef(false)
 const [blocked,setBlocked]=useState(false)
 const [registered,setRegistered]=useState<{
    id:string|null;
    code:string;
    identity:string;
 }|null>(null)
 const canPower=!edit||(
  ['disabled','maintenance'].includes(edit.manual_status)&&
  (edit.connection_status===null||edit.connection_status==='disconnected')
 )
 const canHardware=!edit||(
  canPower&&edit.mapping_complete===true&&
  ['evse.create','connector.create'].every(p=>permissions.includes(p))
 )
 const dateDisplay=(s:string|null|undefined)=>{
  if(!s)return ''
  const a=s.slice(0,10).split('-')
  return a.length===3?[a[2],a[1],a[0]].join('/'):''
 }
 const initialHardware=():Evse[]=>{
  if(!edit)return [{key:1,number:'1',ports:[{key:2,number:'1',port:'1',ocpp:'1',type:'CCS2',powerType:'DC',power:''}]}]
  let key=1
  return edit.evses.map(e=>({
   id:e.id,key:key++,number:String(e.evse_number),
   ports:e.connectors.map(p=>({
    id:p.id,key:key++,number:String(p.connector_number),
    port:String(p.evse_connector_number),
    ocpp:p.ocpp_connector_id===null?'':String(p.ocpp_connector_id),
    type:p.connector_type,powerType:p.power_type,
    power:String(Number(p.max_power_kw))
   }))
  }))
 }
 const [maximized,setMaximized]=useState(false)
 const [mode,setMode]=useState(edit?'manual':''),[protocol,setProtocol]=useState(edit?.ocpp_version??'1.6J'),[code,setCode]=useState(edit?.charger_code??''),[identity,setIdentity]=useState(edit?.ocpp_identity??''),[power,setPower]=useState(edit?String(Number(edit.max_power_kw)):''),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const [evses,setEvses]=useState<Evse[]>(()=>{
  const result=initialHardware()
  seq.current=1+Math.max(2,...result.flatMap(e=>[e.key,...e.ports.map(p=>p.key)]))
  return result
 })
 const [step,setStep]=useState(0),[expanded,setExpanded]=useState(1),[advanced,setAdvanced]=useState(false)
 const [details,setDetails]=useState<Record<string,string>>({station_id:edit?.station_id??'',charger_name:edit?.charger_name??'',vendor:edit?.vendor??'',model:edit?.model??'',serial_number:edit?.serial_number??'',installed_at:dateDisplay(edit?.installed_at)})
 const update=(k:string,v:string)=>setDetails(old=>({...old,[k]:v}))
 const tabs=[t('General','အထွေထွေ'), 'OCPP',t('Hardware','စက်အစိတ်အပိုင်း'),t('Review','ပြန်စစ်ရန်')]
 const dateISO=()=>{const m=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(details.installed_at);if(!m)return '';const iso=`${m[3]}-${m[2]}-${m[1]}`;const d=new Date(iso+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===iso&&m[3]!=='0000'?iso:''}
 const count=evses.reduce((n,e)=>n+e.ports.length,0)
 const next=(values:string[])=>{const used=new Set(values.map(Number));let n=1;while(used.has(n))n++;return String(n)}
 function newPort(old:Evse[],ports:Port[],key:number):Port{const all=old.flatMap(e=>e.ports);return {key,number:next(all.map(p=>p.number)),port:next(ports.map(p=>p.port)),ocpp:next(all.map(p=>p.ocpp)),type:'CCS2',powerType:'DC',power:''}}
 function addEvse(){const key=seq.current++,portKey=seq.current++;setEvses(old=>old.length>=64||old.reduce((n,e)=>n+e.ports.length,0)>=128?old:[...old,{key,number:next(old.map(e=>e.number)),ports:[newPort(old,[],portKey)]}]);setExpanded(key)}
 function addPort(key:number){const portKey=seq.current++;setEvses(old=>old.reduce((n,e)=>n+e.ports.length,0)>=128?old:old.map(e=>e.key===key&&e.ports.length<32?{...e,ports:[...e.ports,newPort(old,e.ports,portKey)]}:e))}
 const hardwareIdsValid=(()=>{const valid=(a:string[])=>a.every(v=>/^\d+$/.test(v)&&Number(v)>0&&Number(v)<=2147483647)&&new Set(a.map(Number)).size===a.length;const all=evses.flatMap(e=>e.ports);return valid(evses.map(e=>e.number))&&valid(all.map(p=>p.number))&&evses.every(e=>valid(e.ports.map(p=>p.port)))&&(protocol!=='1.6J'||valid(all.map(p=>p.ocpp)))})()
 function patch(key:number,change:Partial<Port>){setEvses(old=>old.map(e=>({...e,ports:e.ports.map(p=>p.key===key?{...p,...change}:p)})))}
 function dismiss(){if(!lock.current)close()}
 function buildPayload(){
  const v=(k:string)=>k==='installed_at'?dateISO():(details[k]??'').trim()
  const integer=(s:string)=>{const n=Number(s);if(!/^\d+$/.test(s)||!Number.isInteger(n)||n<1||n>2147483647)throw Error(t('Hardware IDs must be positive integers.','Hardware ID များသည် အပေါင်းကိန်းပြည့် ဖြစ်ရမည်။'));return n}
  const kw=(s:string)=>{const n=Number(s);if(!/^\d+(\.\d{1,3})?$/.test(s)||n<0.001||n>9999999.999)throw Error(t('Enter valid power with up to 3 decimal places.','ပါဝါကို ဒသမ ၃ နေရာအထိ မှန်ကန်စွာ ထည့်ပါ။'));return n}
  const unique=(a:number[])=>new Set(a).size===a.length

   if(details.installed_at&&!dateISO())throw Error(t('Invalid installation date (DD/MM/YYYY).','တပ်ဆင်ရက် မှားနေပါသည်။'));
   const max=kw(power),all=evses.flatMap(e=>e.ports)
   if(code.length>100||Object.values(details).some(x=>x.length>150)||!stations.some(s=>s.id===v('station_id'))||!code.trim()||!v('charger_name')||(!edit&&!/^[A-Za-z0-9._-]{1,150}$/.test(identity.trim())))throw Error(t('Complete required fields and valid OCPP identity.','လိုအပ်သော အချက်အလက်များ ဖြည့်ပါ။'))
   if(!unique(evses.map(e=>integer(e.number)))||!unique(all.map(p=>integer(p.number)))||(protocol==='1.6J'&&!unique(all.map(p=>integer(p.ocpp))))||evses.some(e=>!unique(e.ports.map(p=>integer(p.port)))))throw Error(t('Duplicate hardware IDs.','Hardware ID ထပ်နေပါသည်။'))
   if(all.some(p=>kw(p.power)>max))throw Error(t('Connector power exceeds charger power.','Connector ပါဝါသည် စက်ပါဝါထက် ကျော်နေပါသည်။'))
   return {station_id:v('station_id'),charger_code:code.trim(),charger_name:v('charger_name'),ocpp_version:protocol,ocpp_identity:identity.trim(),max_power_kw:max,...Object.fromEntries(['vendor','model','serial_number','installed_at'].filter(k=>v(k)).map(k=>[k,v(k)])),evses:evses.map(e=>({...(e.id?{id:e.id}:{}),evse_number:integer(e.number),connectors:e.ports.map(p=>({...(p.id?{id:p.id}:{}),connector_number:integer(p.number),evse_connector_number:integer(p.port),ocpp_connector_id:protocol==='1.6J'?integer(p.ocpp):null,connector_type:p.type,power_type:p.powerType,max_power_kw:kw(p.power)}))}))}
 }
 function requestBody(){
  if(!edit)return buildPayload()

  const metadata={
   charger_name:details.charger_name.trim(),
   vendor:details.vendor.trim()||null,
   model:details.model.trim()||null,
   serial_number:details.serial_number.trim()||null,
   installed_at:dateISO()||null,
   max_power_kw:Number(power)
  }

  if(!metadata.charger_name||
     Object.values(details).some(x=>x.length>150)||
     (details.installed_at&&!dateISO())||
     !/^\d+(\.\d{1,3})?$/.test(power)||
     metadata.max_power_kw<0.001||
     metadata.max_power_kw>9999999.999){
   throw Error(t('Invalid general information.','အထွေထွေ အချက်အလက် မှားနေပါသည်။'))
  }

  if(!canPower&&metadata.max_power_kw!==Number(edit.max_power_kw)){
   throw Error('Power editing is unavailable')
  }

  const original={
   charger_name:edit.charger_name,
   vendor:edit.vendor,
   model:edit.model,
   serial_number:edit.serial_number,
   installed_at:edit.installed_at?.slice(0,10)??null,
   max_power_kw:Number(edit.max_power_kw)
  }

  const changedMetadata=Object.fromEntries(
   Object.entries(metadata).filter(([k,v])=>v!==original[k as keyof typeof original])
  )

  const body:{
   configuration_hash:string
   metadata?:object
   evses?:object[]
  }={configuration_hash:edit.configuration_hash}

  if(Object.keys(changedMetadata).length)body.metadata=changedMetadata

  const hardwareChanged=JSON.stringify(evses)!==JSON.stringify(initialHardware())

  if(hardwareChanged){
   if(!canHardware)throw Error('Hardware editing is unavailable')
   const payload=buildPayload()
   if(!payload.evses.length||payload.evses.some(e=>!e.connectors.length)){
    throw Error('At least one EVSE and connector required')
   }

   const remainingE=new Set(evses.map(e=>e.id))
   const remainingC=new Set(evses.flatMap(e=>e.ports.map(p=>p.id)))

   if(edit.evses.some(e=>!remainingE.has(e.id))&&!permissions.includes('evse.delete')){
    throw Error('EVSE removal permission required')
   }

   if(edit.evses.some(e=>e.connectors.some(p=>!remainingC.has(p.id)))&&!permissions.includes('connector.delete')){
    throw Error('Connector removal permission required')
   }

   body.evses=payload.evses
  }

  if(!body.metadata&&!body.evses){
   throw Error(t('No changes to save.','ပြောင်းလဲထားသော အချက်အလက် မရှိပါ။'))
  }

  return body
 }
 let validation=''
 try{requestBody()}catch(err){validation=(err as Error).message}
 async function save(){
  if(lock.current||busy||blocked||step!==3||!!validation)return;setError('')
  let body:ReturnType<typeof requestBody>
  try{body=requestBody()}catch(err){setError((err as Error).message);return}
  lock.current=true;setBusy(true)
  try{
   const endpoint=edit?'/api/v1/chargers/'+encodeURIComponent(edit.id)+'/configure':'/api/v1/chargers/configure'
   const r=await fetch(endpoint,{method:edit?'PATCH':'POST',credentials:'same-origin',cache:'no-store',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body)})
   const j=await r.json();if(!r.ok||j.success!==true)throw Error(String(r.status))
   if(!edit){
    const raw=j.data?.charger?.id??j.data?.charger_id??j.data?.id
    const registeredId=
        typeof raw==='string'&&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw)
            ?raw:null

    setRegistered({
        id:registeredId,
        code:code.trim(),
        identity:identity.trim()
    })

    notify.success('POST','/chargers/configure',body)
    setBusy(false)
    return
   }
  }catch(err){const status=(err as Error).message;setError(status==='409'?(edit?t('Configuration conflict or protected hardware. Close and reopen before retrying.','Configuration ပြောင်းလဲမှု သို့မဟုတ် Hardware ကန့်သတ်ချက်ရှိပါသည်။ ပိတ်ပြီး ပြန်ဖွင့်ပါ။'):t('Conflict: check duplicate code or identity.','စက်ကုဒ် သို့မဟုတ် Identity ထပ်နေခြင်း စစ်ဆေးပါ။')):status==='400'?t('Invalid configuration. Check all fields.','အချက်အလက်များ ပြန်စစ်ပါ။'):status==='401'||status==='403'?t('Session or permission denied.','ဝင်ရောက်ခွင့် စစ်ဆေးပါ။'):t('Save not confirmed. Check charger list before retrying.','မသိမ်းဆည်းမီ စက်စာရင်းကို ပြန်စစ်ပါ။'));if(edit)setBlocked(true);notify.error(edit?'PATCH':'POST');lock.current=false;setBusy(false);return}
  notify.success(edit?'PATCH':'POST',edit?'/chargers/'+edit.id+'/configure':'/chargers/configure',body);saved()
 }
 if(registered){
  return <ChargerRegistrationSuccess
    id={registered.id}
    code={registered.code}
    identity={registered.identity}
    token={token}
    my={my}
    permissions={permissions}
    close={saved}
  />
 }
 const numberInput=(label:string,value:string,change:(s:string)=>void)=><label>{label}<input type="number" min="1" max="2147483647" step="1" required value={value} onChange={e=>change(e.target.value)}/></label>
 return <Modal title={edit?t('Edit Charger','အားသွင်းစက် ပြင်ရန်'):t('Add Charger','အားသွင်းစက် ထည့်ရန်')} close={dismiss} chargerWorkspace={{maximized,toggle:()=>setMaximized(v=>!v),subtitle:t("Charger Configuration Workspace","အားသွင်းစက် သတ်မှတ်ရန်")}}>
 {!mode?<div className="dg-charger-config dg-registration"><h3>{t('Registration Method','မှတ်ပုံတင်နည်း')}</h3><div className="dg-registration-grid"><section><Settings size={32}/><h3>{t('Manual Configuration','ကိုယ်တိုင် သတ်မှတ်ရန်')}</h3><p>{t('Configure charger information, OCPP identity, EVSEs and connectors manually.','စက်အချက်အလက်၊ OCPP Identity နှင့် Connector များ သတ်မှတ်ပါ။')}</p><p>OCPP 1.6J / 2.0.1</p><button className="dg-charger-primary" type="button" onClick={()=>setMode('manual')}>{t('Configure Manually','ကိုယ်တိုင် သတ်မှတ်ရန်')}</button></section><section><Network size={32}/><h3>OCPP Assisted Configuration</h3><p>{t('Discover supported hardware information after connecting a charger.','စက်ချိတ်ဆက်ပြီး အချက်အလက် ရယူရန်။')}</p><p>{t('Connection verification and discovery pending.','ချိတ်ဆက်မှု စစ်ဆေးခြင်း ပြင်ဆင်ဆဲ။')}</p><button type="button" disabled>{t('Coming soon','မကြာမီ ရရှိမည်')}</button></section></div><p>{t('Both methods will use the same OCPP gateway.','နည်းလမ်းနှစ်မျိုးလုံး OCPP Gateway တစ်ခုတည်း အသုံးပြုမည်။')}</p></div>:<form className="dg-charger-config dg-charger-workspace" onSubmit={(e:FormEvent<HTMLFormElement>)=>e.preventDefault()} noValidate>
 <fieldset disabled={busy}><nav className="dg-charger-tabs" aria-label="Configuration steps">{tabs.map((label,i)=><button key={i} type="button" aria-current={step===i?'step':undefined} onClick={()=>{setStep(i);setError('')}}>{i+1}. {label}</button>)}</nav><div className="dg-charger-split"><div className="dg-charger-main"><section hidden={step!==0}><h3>{t('General Information','အထွေထွေ အချက်အလက်')}</h3><div className="dg-charger-grid">
 <label>{t('Station','စခန်း')} *<select name="station_id" disabled={!!edit} required value={details.station_id} onChange={e=>update('station_id',e.target.value)}><option value="">{t('Select station','စခန်းရွေးပါ')}</option>{stations.map(s=><option key={s.id} value={s.id}>{s.station_code} — {s.station_name}</option>)}</select></label>
 <label>{t('Charger Code','စက်ကုဒ်')} *<input readOnly={!!edit} required maxLength={100} value={code} onChange={e=>setCode(e.target.value)}/></label>
 <label>{t('Charger Name','စက်အမည်')} *<input name="charger_name" required maxLength={150} value={details.charger_name} onChange={e=>update('charger_name',e.target.value)}/></label>
 {([['vendor','Vendor','ထုတ်လုပ်သူ'],['model','Model','မော်ဒယ်'],['serial_number','Serial Number','စက်နံပါတ်']] as const).map(([k,en,mm])=><label key={k}>{t(en,mm)}<input name={k} maxLength={150} value={details[k]} onChange={e=>update(k,e.target.value)}/></label>)}
 <label>{t('Installation Date','တပ်ဆင်ရက်')}<input type="text" placeholder="DD/MM/YYYY" maxLength={10} name="installed_at" value={details.installed_at} onChange={e=>update('installed_at',e.target.value)}/></label>
 <label>{t('Maximum Power (kW)','အများဆုံး ပါဝါ (kW)')} *<input type="number" required min="0.001" max="9999999.999" step="0.001" readOnly={!canPower} value={power} onChange={e=>setPower(e.target.value)}/></label><label>{edit?t('Current Status','လက်ရှိ အခြေအနေ'):t('Initial Status','ကနဦး အခြေအနေ')}<span className="dg-initial-status">{edit?.manual_status??t('Disabled','ပိတ်ထားသည်')}</span></label></div>
 </section><section hidden={step!==1}><h3>OCPP Configuration</h3><div className="dg-charger-grid"><label>OCPP Version<select disabled={!!edit} value={protocol} onChange={e=>setProtocol(e.target.value)}><option>1.6J</option><option>2.0.1</option></select></label><label>OCPP Identity *<input readOnly={!!edit} required maxLength={150} value={identity} onChange={e=>setIdentity(e.target.value)}/></label><button type="button" disabled={!!edit} onClick={()=>setIdentity(code)}>{t('Use Charger Code','စက်ကုဒ် အသုံးပြုရန်')}</button><label>WebSocket Subprotocol<input readOnly value={protocol==='1.6J'?'ocpp1.6':'ocpp2.0.1'}/></label></div>
 <p>{t('Simulator / Physical Charger: endpoint and credentials not provisioned yet.','Simulator / စက်အစစ် ချိတ်ဆက်ရန် Endpoint နှင့် Credential မသတ်မှတ်ရသေးပါ။')}</p>
 </section><section className="dg-hardware-step" hidden={step!==2}><div className="dg-hardware-heading"><h3>{t("Hardware Configuration","စက်အစိတ်အပိုင်း သတ်မှတ်ရန်")}</h3><button type="button" disabled={!canHardware||evses.length>=64||count>=128} onClick={addEvse}>+ Add EVSE</button></div><div className="dg-hardware-scroll">
 {!canHardware&&<p role="status">{t('Hardware is read-only in the current state or with your permissions.','လက်ရှိ အခြေအနေ သို့မဟုတ် ခွင့်ပြုချက်အရ Hardware ပြင်၍မရပါ။')}</p>}
 <fieldset disabled={!canHardware}><p className="dg-hardware-help">{t('IDs are suggested automatically. Verify actual charger IDs in Advanced Hardware IDs.','Hardware ID များကို အလိုအလျောက် အကြံပြုထားပါသည်။ စက်အစစ်၏ ID များကို ပြန်စစ်ပါ။')}</p><label className="dg-advanced-toggle"><input type="checkbox" checked={advanced} onChange={e=>setAdvanced(e.target.checked)}/>{t('Advanced Hardware IDs','Hardware ID အသေးစိတ်')}</label>{!hardwareIdsValid&&<p className="dg-charger-validation" role="status">{t('Invalid or duplicate hardware IDs. Open Advanced Hardware IDs to correct them.','Hardware ID များကို ပြန်စစ်ပါ။')}</p>}{evses.map(e=><section className="dg-charger-hardware" key={e.key}><button type="button" className="dg-evse-toggle" aria-expanded={expanded===e.key} onClick={()=>setExpanded(expanded===e.key?0:e.key)}><span><Zap size={16}/> EVSE {e.number.padStart(2,"0")} <small>{e.ports.length} {e.ports.length===1?"Connector":"Connectors"}</small></span>{expanded===e.key?<ChevronUp size={18}/>:<ChevronDown size={18}/>}</button><div className="dg-evse-content" hidden={expanded!==e.key}><div className="dg-charger-grid">{advanced?numberInput('EVSE Number',e.number,n=>setEvses(old=>old.map(x=>x.key===e.key?{...x,number:n}:x))):<span/>}<button className="dg-remove-evse" type="button" disabled={evses.length===1||!!(edit&&e.id&&(!permissions.includes('evse.delete')||!permissions.includes('connector.delete')))} onClick={()=>{if(!edit||window.confirm(t('Remove this EVSE and its connectors?','EVSE နှင့် Connector များ ဖယ်ရှားမည်လား။')))setEvses(old=>old.filter(x=>x.key!==e.key))}}><Trash2 size={16}/><span className="dg-sr-only">{t('Remove EVSE','EVSE ဖယ်ရန်')}</span></button></div>
 {e.ports.map(p=><div className="dg-charger-port" key={p.key}><strong className="dg-port-heading">Connector {p.number.padStart(2,"0")}</strong><div className="dg-port-fields">{advanced&&<div className="dg-port-ids">{numberInput('Connector Number',p.number,n=>patch(p.key,{number:n}))}{numberInput('EVSE Connector Number',p.port,n=>patch(p.key,{port:n}))}{protocol==='1.6J'&&numberInput('OCPP Connector ID',p.ocpp,n=>patch(p.key,{ocpp:n}))}</div>}<div className="dg-port-specs"><label>{t('Connector Type','ချိတ်ဆက်ပေါက် အမျိုးအစား')}<select value={p.type} onChange={x=>patch(p.key,{type:x.target.value})}>{['CCS2','CCS1','GB/T DC','GB/T AC','CHAdeMO','Type 2','Type 1','NACS'].map(x=><option key={x}>{x}</option>)}</select></label><label>{t('Power Type','လျှပ်စစ် အမျိုးအစား')}<select value={p.powerType} onChange={x=>patch(p.key,{powerType:x.target.value})}><option>DC</option><option>AC</option></select></label><label>{t('Maximum Power (kW)','အများဆုံး ပါဝါ (kW)')}<input type="number" min="0.001" max="9999999.999" step="0.001" required value={p.power} onChange={x=>patch(p.key,{power:x.target.value})}/></label></div></div><button className="dg-remove-port" type="button" disabled={e.ports.length===1||!!(edit&&p.id&&!permissions.includes('connector.delete'))} onClick={()=>{if(!edit||window.confirm(t('Remove this connector?','Connector ဖယ်ရှားမည်လား။')))setEvses(old=>old.map(x=>x.key===e.key?{...x,ports:x.ports.filter(y=>y.key!==p.key)}:x))}}><Trash2 size={16}/><span className="dg-sr-only">{t('Remove Connector','Connector ဖယ်ရန်')}</span></button></div>)}
 <button type="button" disabled={e.ports.length>=32||count>=128} onClick={()=>addPort(e.key)}>+ {t('Add Connector to EVSE','Connector ထည့်ရန် EVSE')} {e.number}</button></div></section>)}</fieldset></div>

 </section><section hidden={step!==3}><h3>{t('Review Configuration','အချက်အလက် ပြန်စစ်ရန်')}</h3><dl className="dg-charger-review">{Object.entries({Station:stations.find(s=>s.id===details.station_id)?.station_name,Code:code,Name:details.charger_name,Vendor:details.vendor,Model:details.model,Serial:details.serial_number,Date:details.installed_at,Identity:identity,Protocol:protocol,Status:edit?.manual_status??'Disabled'}).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||'—'}</dd></div>)}</dl>{evses.map(e=><div className="dg-charger-review-port" key={e.key}><strong>EVSE {e.number}</strong>{e.ports.map(p=><p key={p.key}>Connector {p.number} · Port {p.port}{protocol==='1.6J'?` · OCPP ID ${p.ocpp}`:''} · {p.type} · {p.powerType} · {p.power||'—'} kW</p>)}</div>)}</section></div>
 <aside className="dg-charger-summary"><h3>{t('Configuration Summary','အချက်အလက် အနှစ်ချုပ်')}</h3><div className="dg-summary-scroll"><div className="dg-charger-rating"><strong>{code||t('New Charger','စက်အသစ်')}</strong><b>{power||'—'} kW</b><span>OCPP {protocol}</span></div><div className="dg-charger-counts"><div>EVSEs<b>{evses.length}</b></div><div>Connectors<b>{count}</b></div></div><h4>Hardware Topology</h4><div className="dg-charger-tree">{evses.map(e=><div key={e.key}><strong>EVSE {e.number.padStart(2,"0")}</strong>{e.ports.map(p=><small key={p.key}>Connector {p.number} · {p.type} · {p.power||'—'} kW</small>)}</div>)}</div><p>{edit?edit.manual_status+' · '+(edit.connection_status??'Not registered'):t('Disabled · Not connected','ပိတ်ထားသည် · မချိတ်ဆက်ရသေးပါ')}</p></div></aside></div>
 {step===3&&validation&&<p className="dg-charger-validation" role="status">{validation}</p>}
 {error&&<p role="alert" className="dg-charger-error">{error}</p>}
 <footer><span>{t('Step','အဆင့်')} {step+1} / 4</span><button type="button" onClick={dismiss}>{t('Cancel','ပယ်ဖျက်ရန်')}</button><button type="button" disabled={step===0} onClick={()=>{setStep(step-1);setError('')}}>{t('Back','နောက်သို့')}</button>{step<3?<button key="wizard-next" type="button" onClick={()=>{setStep(step+1);setError('')}}>{t('Next','ရှေ့သို့')}</button>:<button key="wizard-save" type="button" onClick={()=>void save()} disabled={busy||blocked||!!validation}>{busy?t('Saving...','သိမ်းဆည်းနေသည်...'):edit?t('Save Changes','ပြောင်းလဲမှု သိမ်းရန်'):t('Save Charger','သိမ်းဆည်းရန်')}</button>}</footer></fieldset></form>}
 </Modal>
}
