import TariffAssignmentPanel from '../tariffs/TariffAssignmentPanel'
import ChargerOcppCredentialTab from './ChargerOcppCredentialTab';
import {useEffect,useState} from 'react'
import {Zap,Plug,RefreshCw} from 'lucide-react'
import {Modal} from '../administration/Catalog'
import './charger-details.css'
import ChargerActivityTab from './ChargerActivityTab'

type Props={
    ocppPermissions: string[]
    activityAllowed: boolean
    id:string
    token:string
    my:boolean
    stationCode:string
    stationName:string
    close:()=>void
}

type DataRow=Record<string,unknown>

type Hardware={
    charger:DataRow
    evses:DataRow[]
    connectors:DataRow[]
    ocpp_identity:DataRow|null
    unmapped_connectors?:DataRow[]
    summary?:DataRow
}

type Tab='overview'|'hardware'|'ocpp'|'activity'|'tariffs'

function display(value:unknown):string{
    if(value===null||value===undefined||value==='') return '—'
    if(typeof value==='object') return '—'
    return String(value)
}

function power(value:unknown):string{
    if(value===null||value===undefined||value==='') return '—'
    const n=Number(value)
    return Number.isFinite(n)
        ?n.toLocaleString(undefined,{maximumFractionDigits:3})+' kW'
        :'—'
}

export default function ChargerDetailsModal({
    id,token,my,stationCode,stationName,close,ocppPermissions,activityAllowed
}:Props){

    const t=(en:string,mm:string)=>my?mm:en

    const [data,setData]=useState<Hardware|null>(null)
    const [loading,setLoading]=useState(true)
    const [error,setError]=useState('')
    const [revision,setRevision]=useState(0)
    const [maximized,setMaximized]=useState(false)
    const [tab,setTab]=useState<Tab>('overview')

    useEffect(()=>{
        const controller=new AbortController()
        let live=true

        setLoading(true)
        setError('')
        setData(null)

        async function load(){
            try{
                const response=await fetch(
                    '/api/v1/chargers/'+encodeURIComponent(id)+'/hardware',
                    {
                        method:'GET',
                        headers:{
                            Authorization:'Bearer '+token
                        },
                        credentials:'same-origin',
                        cache:'no-store',
                        signal:controller.signal
                    }
                )

                if(!response.ok){
                    throw new Error(String(response.status))
                }

                const json=await response.json()

                if(json.success===false){
                    throw new Error('request')
                }

                // DGCHARGE_HARDWARE_RESPONSE_V2
                const result=json.data??json

                if(
                    !result||
                    !result.charger||
                    result.charger.id!==id||
                    !Array.isArray(result.evses)||
                    !Array.isArray(result.unmapped_connectors)||
                    !result.summary
                ){
                    throw new Error('response')
                }

                const evses:DataRow[]=result.evses

                const mapped:DataRow[]=[]

                const evseIds=new Set<unknown>()
                const connectorIds=new Set<unknown>()

                for(const evse of evses){
                    if(
                        !evse||
                        typeof evse.id!=='string'||
                        evse.charger_id!==id||
                        evseIds.has(evse.id)||
                        !Array.isArray(evse.connectors)
                    ){
                        throw new Error('evse-response')
                    }

                    evseIds.add(evse.id)

                    for(const connector of evse.connectors){
                        if(
                            !connector||
                            typeof connector.id!=='string'||
                            connector.charger_id!==id||
                            connector.evse_id!==evse.id||
                            connectorIds.has(connector.id)
                        ){
                            throw new Error('connector-response')
                        }

                        connectorIds.add(connector.id)
                        mapped.push(connector)
                    }
                }

                const unmapped:DataRow[]=result.unmapped_connectors

                for(const connector of unmapped){
                    if(
                        !connector||
                        typeof connector.id!=='string'||
                        connector.charger_id!==id||
                        connector.evse_id!==null||
                        connectorIds.has(connector.id)
                    ){
                        throw new Error('unmapped-response')
                    }

                    connectorIds.add(connector.id)
                }

                const connectors=[...mapped,...unmapped]

                if(
                    Number(result.summary.evse_count)!==evses.length||
                    Number(result.summary.connector_count)!==connectors.length||
                    Number(result.summary.mapped_connector_count)!==mapped.length||
                    Number(result.summary.unmapped_connector_count)!==unmapped.length
                ){
                    throw new Error('summary-response')
                }

                if(
                    result.ocpp_identity!==null&&
                    (
                        !result.ocpp_identity||
                        result.ocpp_identity.charger_id!==id
                    )
                ){
                    throw new Error('ocpp-response')
                }

                const normalized:Hardware={
                    charger:result.charger,
                    evses,
                    connectors,
                    ocpp_identity:result.ocpp_identity,
                    unmapped_connectors:unmapped,
                    summary:result.summary
                }

                if(live) setData(normalized)

            }catch(e){
                if(live&&!controller.signal.aborted){
                    setError(
                        e instanceof Error?e.message:'request'
                    )
                }
            }finally{
                if(live) setLoading(false)
            }
        }

        void load()

        return ()=>{
            live=false
            controller.abort()
        }
    },[id,token,revision])

    const c=data?.charger
    const o=data?.ocpp_identity

    const tabs:{id:Tab;label:string}[]=[
        {id:'overview',label:t('Overview','အထွေထွေ')},
        {id:'hardware',label:t('Hardware','စက်ဖွဲ့စည်းပုံ')},
        {id:'ocpp',label:'OCPP'},
        {id:'activity',label:t('Activity','မှတ်တမ်း')},...(ocppPermissions.includes('tariff.view')?[{id:'tariffs' as const,label:t('Tariffs','နှုန်းထားများ')}]:[])
    ]

    function field(label:string,value:unknown){
        return <div className="dg-detail-field" key={label}>
            <span>{label}</span>
            <strong>{display(value)}</strong>
        </div>
    }

    function status(value:unknown){
        if(value==='enabled') return t('Enabled','ဖွင့်ထားသည်')
        if(value==='disabled') return t('Disabled','ပိတ်ထားသည်')
        if(value==='maintenance') return t('Maintenance','ပြုပြင်နေသည်')
        if(value==='connected') return t('Connected','ချိတ်ဆက်ထားသည်')
        if(value==='disconnected') return t('Disconnected','ချိတ်ဆက်မထားပါ')
        if(value==='pending') return t('Pending','စောင့်ဆိုင်းနေသည်')
        if(value==='unknown') return t('Unknown','မသိရသေးပါ')
        return display(value)
    }

    function date(value:unknown){
        if(!value) return '—'

        const parsed=new Date(String(value))

        return Number.isNaN(parsed.getTime())
            ?display(value)
            :parsed.toLocaleString(my?'my-MM':'en-GB')
    }

    function errorLabel(){
        if(error==='401'){
            return t(
                'Session expired. Please sign in again.',
                'Session သက်တမ်းကုန်ဆုံးပါပြီ။ ပြန်လည်ဝင်ရောက်ပါ။'
            )
        }

        if(error==='403'){
            return t(
                'You do not have permission to view this charger.',
                'ဤအားသွင်းစက်ကို ကြည့်ရှုခွင့်မရှိပါ။'
            )
        }

        if(error==='404'){
            return t(
                'Charger not found.',
                'အားသွင်းစက် မတွေ့ပါ။'
            )
        }

        return t(
            'Unable to load charger details.',
            'အချက်အလက် ရယူ၍မရပါ။'
        )
    }

    return <Modal
        title={t('Charger Details','အားသွင်းစက် အသေးစိတ်')}
        close={close}
        chargerWorkspace={{
            maximized,
            toggle:()=>setMaximized(v=>!v),
            subtitle:t('Read-only configuration','ကြည့်ရှုရန်သီးသန့်')
        }}
    >
        <div className="dg-details">

            {loading&&<div role="status" className="dg-detail-message">
                {t('Loading charger details...','အချက်အလက် ရယူနေသည်...')}
            </div>}

            {error&&<div role="alert" className="dg-detail-message">
                <p>{errorLabel()}</p>
                {error!=='401'&&error!=='403'&&<button
                    type="button"
                    onClick={()=>setRevision(v=>v+1)}
                >
                    <RefreshCw size={15}/>
                    {t('Retry','ပြန်ကြိုးစားရန်')}
                </button>}
            </div>}

            {data&&c&&<>

                <div className="dg-detail-heading">
                    <div className="dg-detail-icon">
                        <Zap size={24}/>
                    </div>

                    <div>
                        <h2>{display(c.charger_name)}</h2>
                        <p>{display(c.charger_code)} · {stationCode}</p>
                    </div>

                    <span className={'dg-detail-status '+display(c.manual_status)}>
                        {status(c.manual_status)}
                    </span>
                </div>

                <div className="dg-detail-summary">
                    <div>
                        <span>{t('Maximum Power','အမြင့်ဆုံးပါဝါ')}</span>
                        <strong>{power(c.max_power_kw)}</strong>
                    </div>
                    <div>
                        <span>EVSEs</span>
                        <strong>{data.evses.length}</strong>
                    </div>
                    <div>
                        <span>{t('Connectors','ချိတ်ဆက်ပေါက်များ')}</span>
                        <strong>{data.connectors.length}</strong>
                    </div>
                </div>

                <nav
                    className="dg-detail-tabs"
                    aria-label={t('Charger details','အားသွင်းစက် အသေးစိတ်')}
                >
                    {tabs.map(item=><button
                        key={item.id}
                        type="button"
                        aria-pressed={tab===item.id}
                        className={tab===item.id?'selected':''}
                        onClick={()=>setTab(item.id)}
                    >
                        {item.label}
                    </button>)}
                </nav>

                <section className="dg-detail-content">

                    {tab==='overview'&&<>
                        <h3>{t('General Information','အထွေထွေ အချက်အလက်')}</h3>

                        <div className="dg-detail-fields">
                            {field(t('Station Code','စခန်းကုဒ်'),stationCode)}
                            {field(t('Station Name','စခန်းအမည်'),stationName)}
                            {field(t('Charger Code','စက်ကုဒ်'),c.charger_code)}
                            {field(t('Charger Name','စက်အမည်'),c.charger_name)}
                            {field(t('Vendor','ထုတ်လုပ်သူ'),c.vendor)}
                            {field(t('Model','မော်ဒယ်'),c.model)}
                            {field(t('Serial Number','စက်အမှတ်စဉ်'),c.serial_number)}
                            {field(t('Installation Date','တပ်ဆင်ရက်'),c.installed_at)}
                            {field(t('Maximum Power','အမြင့်ဆုံးပါဝါ'),power(c.max_power_kw))}
                            {field('OCPP',c.ocpp_version)}
                            {field(t('Manual Status','စီမံခန့်ခွဲမှု အခြေအနေ'),status(c.manual_status))}
                        </div>
                    </>}

                    {tab==='hardware'&&<>
                        <h3>{t('Hardware Configuration','စက်ဖွဲ့စည်းပုံ')}</h3>

                        {!data.evses.length&&<p className="dg-detail-message">
                            {t('No EVSEs configured.','EVSE သတ်မှတ်မထားပါ။')}
                        </p>}

                        {data.evses.map(e=><article
                            className="dg-detail-evse"
                            key={display(e.id)}
                        >
                            <header>
                                <Zap size={16}/>
                                <strong>EVSE {display(e.evse_number)}</strong>
                                <span>{status(e.status)}</span>
                            </header>

                            {!data.connectors.some(p=>p.evse_id===e.id)&&
                                <p className="dg-detail-message">
                                    {t('No connectors mapped.','ချိတ်ဆက်ပေါက် မရှိပါ။')}
                                </p>
                            }

                            {data.connectors.filter(
                                p=>p.evse_id===e.id
                            ).map(p=><div
                                className="dg-detail-connector"
                                key={display(p.id)}
                            >
                                <div className="dg-detail-connector-title">
                                    <Plug size={18}/>
                                    <strong>
                                        Connector {display(p.connector_number)}
                                    </strong>
                                    <b>{power(p.max_power_kw)}</b>
                                </div>

                                <div className="dg-detail-fields">
                                    {field(t('Connector Type','ပေါက်အမျိုးအစား'),p.connector_type)}
                                    {field(t('Power Type','ပါဝါအမျိုးအစား'),p.power_type)}
                                    {field('EVSE Port',p.evse_connector_number)}

                                    {c.ocpp_version==='1.6J'&&
                                        field('OCPP Connector ID',p.ocpp_connector_id)
                                    }
                                </div>
                            </div>)}
                        </article>)}

                        {data.connectors.some(
                            p=>!data.evses.some(e=>e.id===p.evse_id)
                        )&&<div role="alert" className="dg-detail-warning">

                            {t(
                                'Unmapped connectors detected.',
                                'EVSE နှင့် မချိတ်ဆက်ထားသော ပေါက်များရှိသည်။'
                            )}

                            {data.connectors.filter(
                                p=>!data.evses.some(e=>e.id===p.evse_id)
                            ).map(p=><div key={display(p.id)}>
                                Connector {display(p.connector_number)}
                                {' · '}{power(p.max_power_kw)}
                            </div>)}

                        </div>}
                    </>}

                    {tab==='ocpp' && (
    <ChargerOcppCredentialTab
        key={id}
        id={id}
        token={token}
        my={my}
        permissions={ocppPermissions}
    />
)}
{tab==='ocpp'&&<>
                        <h3>OCPP Configuration</h3>

                        <div className="dg-detail-fields">
                            {field('OCPP Version',c.ocpp_version)}
                            {field('OCPP Identity',o?.identity)}
                            {field('WebSocket Subprotocol',
                                c.ocpp_version==='1.6J'?'ocpp1.6':
                                c.ocpp_version==='2.0.1'?'ocpp2.0.1':'—'
                            )}
                            {field(t('Connection Status','ချိတ်ဆက်မှု အခြေအနေ'),status(o?.connection_status))}
                            {field(t('Registration Status','မှတ်ပုံတင်မှု အခြေအနေ'),status(o?.registration_status))}
                            {field(t('Last Connected','နောက်ဆုံး ချိတ်ဆက်ချိန်'),date(o?.last_connected_at))}
                            {field(t('Last Disconnected','နောက်ဆုံး ပြတ်တောက်ချိန်'),date(o?.last_disconnected_at))}
                        </div>

                        {!o&&<p className="dg-detail-warning">
                            {t(
                                'OCPP identity is not registered.',
                                'OCPP Identity မှတ်ပုံတင်မထားပါ။'
                            )}
                        </p>}
                    </>}

                    {tab==='tariffs'&&ocppPermissions.includes('tariff.view')&&<>
    
    {data.connectors.map(p=>
        <TariffAssignmentPanel readOnly
            key={String(p.id)}
            scope="connector"
            id={String(p.id)}
            label={'Connector '+display(p.connector_number)}
            token={token}
            my={my}
            permissions={ocppPermissions}
        />
    )}
</>}
{tab==='activity'&&
                        <ChargerActivityTab
                            key={id}
                            id={id}
                            token={token}
                            my={my}
                            allowed={activityAllowed}
                        />
                    }

                </section>
            </>}

            <footer className="dg-detail-footer">
                <span>{tab==='tariffs'?t('Tariff Management','နှုန်းထားစီမံမှု'):t('Read-only','ကြည့်ရှုရန်သီးသန့်')}</span>
                <button type="button" onClick={close}>
                    {t('Close','ပိတ်ရန်')}
                </button>
            </footer>

        </div>
    </Modal>
}