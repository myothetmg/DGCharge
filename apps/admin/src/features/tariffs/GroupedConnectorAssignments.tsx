// DGCHARGE_CONNECTOR_ONLY_UI_V1
// DGCHARGE_TARIFF_UI_R05_R01
// DGCHARGE_TARIFF_UI_R03
import {
    useEffect,
    useMemo,
    useState,
    type ReactNode
} from 'react'
import TariffAssignmentPanel from './TariffAssignmentPanel'
import {
    tariffApi,
    rateLabel,
    errorLabel
} from './tariff-api'
import './grouped-connector-assignments.css'
type Scope='station'|'charger'|'connector'
type Station={
    id:string
    station_code:string
    station_name:string
}
type Charger={
    id:string
    charger_code:string
    charger_name?:string
    station_id:string
    station_name?:string
}
type Connector={
    id:string
    evse_id:string
    connector_number:string
    connector_type:string
    power_kw:string
}
type Evse={
    id:string
    number:string
    connectors:Connector[]
}
type Hardware={
    charger:Charger
    evses:Evse[]
}
type Effective={
    connector_id:string
    available:boolean
    tariff:{
        tariff_id:string
        tariff_code:string
        tariff_name:string
        price_per_kwh:string|number
        source_type:Scope
    }|null
}
type Editor={
    scope:Scope
    id:string
    label:string
}
type Props={
    token:string
    my:boolean
    permissions:string[]
    stations:Station[]
    chargers:Charger[]
    loading:boolean
    error:string
    refresh:()=>void
    historyOnly?:boolean
}
type RateResult=
    |{kind:'ready';data:Effective}
    |{kind:'error'}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function object(value:unknown):Record<string,unknown>{
    if(!value||
        typeof value!=='object'||
        Array.isArray(value))
        throw Error('Invalid API object')
    return value as Record<string,unknown>
}
function id(value:unknown):string{
    if(typeof value!=='string'||!UUID.test(value))
        throw Error('Invalid resource identifier')
    return value
}
function text(value:unknown):string{
    if(typeof value==='string'&&value.trim())
        return value.trim()
    if(typeof value==='number'&&Number.isFinite(value))
        return String(value)
    return ''
}
function first(...values:unknown[]):string{
    return values.map(text).find(Boolean)??''
}
async function chargerHardware(
    token:string,
    charger:Charger,
    signal:AbortSignal
):Promise<Hardware>{
    const response=await fetch(
        '/api/v1/chargers/'+encodeURIComponent(charger.id)+'/hardware',
        {
            headers:{
                Authorization:'Bearer '+token,
                Accept:'application/json'
            },
            credentials:'same-origin',
            cache:'no-store',
            redirect:'error',
            signal:AbortSignal.any([
                signal,
                AbortSignal.timeout(15000)
            ])
        }
    )
    if(!response.ok)
        throw Error('Charger hardware HTTP '+response.status)
    const json=object(await response.json())
    if(json.success!==true)
        throw Error('Charger hardware response failed')
    const data=object(json.data)
    const detail=data.charger
        ?object(data.charger)
        :data
    if(id(detail.id)!==charger.id)
        throw Error('Charger identity mismatch')
    if(detail.station_id!==undefined&&
        id(detail.station_id)!==charger.station_id)
        throw Error('Charger station mismatch')
    if(!data.charger)
        throw Error('Hardware charger missing')

    if(!Array.isArray(data.unmapped_connectors))
        throw Error('Unmapped connector list missing')

    if(data.unmapped_connectors.length!==0)
        throw Error('Unmapped connectors detected. Correct charger hardware configuration first.')

    const summary=object(data.summary)
    const evseRows=data.evses

    if(!Array.isArray(evseRows))
        throw Error('EVSE list missing')

    const hardwareEvseIds=new Set<string>()
    const hardwareConnectorIds=new Set<string>()

    for(const value of evseRows){
        const row=object(value)
        const evseId=id(row.id)

        if(id(row.charger_id)!==charger.id)
            throw Error('EVSE charger mismatch')

        if(hardwareEvseIds.has(evseId))
            throw Error('Duplicate EVSE identifier')

        hardwareEvseIds.add(evseId)

        if(!Array.isArray(row.connectors))
            throw Error('EVSE connector list missing')

        for(const value of row.connectors){
            const connector=object(value)
            const connectorId=id(connector.id)

            if(id(connector.charger_id)!==charger.id)
                throw Error('Connector charger mismatch')

            if(id(connector.evse_id)!==evseId)
                throw Error('Connector EVSE mismatch')

            if(hardwareConnectorIds.has(connectorId))
                throw Error('Duplicate connector identifier')

            hardwareConnectorIds.add(connectorId)
        }
    }

    if(
        Number(summary.evse_count)!==hardwareEvseIds.size||
        Number(summary.connector_count)!==hardwareConnectorIds.size||
        Number(summary.mapped_connector_count)!==hardwareConnectorIds.size||
        Number(summary.unmapped_connector_count)!==0
    ){
        throw Error('Hardware summary mismatch')
    }
    if(!Array.isArray(evseRows))
        throw Error('EVSE list missing')
    const evses:Evse[]=[]
    const evseMap=new Map<string,Evse>()
    const connectorIds=new Set<string>()
    for(const value of evseRows){
        const row=object(value)
        const evseId=id(row.id)
        if(evseMap.has(evseId))
            throw Error('Duplicate EVSE identifier')
        if(row.charger_id!==undefined&&
            id(row.charger_id)!==charger.id)
            throw Error('EVSE charger mismatch')
        const evse:Evse={
            id:evseId,
            number:first(
                row.evse_number,
                row.evse_no,
                row.evse_index,
                row.ocpp_evse_id,
                row.evse_id,
                evseId
            ),
            connectors:[]
        }
        evses.push(evse)
        evseMap.set(evseId,evse)
    }
    function addConnector(
        value:unknown,
        parentId?:string
    ){
        const row=object(value)
        const connectorId=id(row.id)
        if(connectorIds.has(connectorId))
            throw Error('Duplicate connector identifier')
        if(row.charger_id!==undefined&&
            id(row.charger_id)!==charger.id)
            throw Error('Connector charger mismatch')
        const evseId=row.evse_id!==undefined
            ?id(row.evse_id)
            :parentId
        if(!evseId||!evseMap.has(evseId))
            throw Error('Connector EVSE relationship missing')
        if(parentId&&evseId!==parentId)
            throw Error('Connector EVSE mismatch')
        connectorIds.add(connectorId)
        evseMap.get(evseId)!.connectors.push({
            id:connectorId,
            evse_id:evseId,
            connector_number:first(
                row.connector_number,
                row.connector_no,
                row.port_number,
                row.ocpp_connector_id,
                connectorId
            ),
            connector_type:first(
                row.connector_type_name,
                row.connector_type_code,
                row.connector_type
            ),
            power_kw:first(
                row.max_power_kw,
                row.power_kw,
                row.rated_power_kw
            )
        })
    }
    const flat=data.connectors??detail.connectors
    if(Array.isArray(flat)){
        for(const row of flat)
            addConnector(row)
    }else{
        for(const value of evseRows){
            const row=object(value)
            if(!Array.isArray(row.connectors))
                throw Error('Connector list missing')
            for(const connector of row.connectors)
                addConnector(connector,id(row.id))
        }
    }
    evses.sort((a,b)=>
        a.number.localeCompare(b.number,undefined,{numeric:true})
    )
    for(const evse of evses){
        evse.connectors.sort((a,b)=>
            a.connector_number.localeCompare(
                b.connector_number,
                undefined,
                {numeric:true}
            )
        )
    }
    return {charger,evses}
}
async function effectiveRate(
    token:string,
    connectorId:string,
    signal:AbortSignal
):Promise<RateResult>{
    try{
        const data=await tariffApi<Effective>(
            token,
            '/effective/'+encodeURIComponent(connectorId),
            'GET',
            undefined,
            signal
        )
        if(data.connector_id!==connectorId||
            typeof data.available!=='boolean'||
            data.available!==Boolean(data.tariff))
            throw Error('Effective tariff response mismatch')
        if(data.tariff){
            if(!['station','charger','connector'].includes(
                data.tariff.source_type
            ))throw Error('Invalid tariff source')
            const amount=Number(data.tariff.price_per_kwh)
            if(!Number.isSafeInteger(amount)||amount<=0)
                throw Error('Invalid tariff rate')
        }
        return {kind:'ready',data}
    }catch{
        return {kind:'error'}
    }
}
export default function GroupedConnectorAssignments({
    token,my,permissions,stations,chargers,
    loading,error,refresh,historyOnly=false
}:Props){
    const t=(en:string,mm:string)=>my?mm:en
    const editable=!historyOnly&&
        permissions.includes('tariff.update')
    const [stationFilter,setStationFilter]=useState('')
    const [search,setSearch]=useState('')
    const [typeFilter,setTypeFilter]=useState('')
    const [statusFilter,setStatusFilter]=useState('all')
    const [hardware,setHardware]=useState<Record<string,Hardware>>({})
    const [hardwareErrors,setHardwareErrors]=useState<Record<string,string>>({})
    const [rates,setRates]=useState<Record<string,RateResult>>({})
    const [editor,setEditor]=useState<Editor|null>(null)
    const [busy,setBusy]=useState(false)
    const [rateRefresh,setRateRefresh]=useState(0)
    const [collapsed,setCollapsed]=useState<Set<string>>(new Set())
    const isCollapsed=(key:string)=>
        key.startsWith('charger:')
            ?!collapsed.has(key)
            :collapsed.has(key)
    const stationMap=useMemo(
        ()=>new Map(stations.map(s=>[s.id,s])),
        [stations]
    )
    const visibleChargers=useMemo(()=>{
        const q=search.trim().toLowerCase()
        return chargers.filter(c=>{
            if(stationFilter&&c.station_id!==stationFilter)
                return false
            const station=stationMap.get(c.station_id)
            return !q||[
                c.charger_code,
                c.charger_name,
                station?.station_code,
                station?.station_name
            ].some(v=>String(v??'').toLowerCase().includes(q))
        })
    },[chargers,stationFilter,search,stationMap])
    useEffect(()=>{
        if(loading||error)return
        const controller=new AbortController()
        const signal=controller.signal
        setHardware({})
        setHardwareErrors({})
        setRates({})
        async function load(){
            for(let i=0;i<chargers.length;i+=3){
                if(signal.aborted)return
                const batch=chargers.slice(i,i+3)
                await Promise.all(batch.map(async charger=>{
                    try{
                        const result=await chargerHardware(
                            token,charger,signal
                        )
                        if(!signal.aborted)
                            setHardware(old=>({
                                ...old,
                                [charger.id]:result
                            }))
                    }catch(e){
                        if(!signal.aborted)
                            setHardwareErrors(old=>({
                                ...old,
                                [charger.id]:e instanceof Error
                                    ?e.message
                                    :'Hardware load failed'
                            }))
                    }
                }))
            }
        }
        void load()
        return()=>controller.abort()
    },[token,chargers,loading,error])
    const connectorIds=useMemo(
        ()=>Object.values(hardware).flatMap(h=>
            h.evses.flatMap(e=>e.connectors.map(c=>c.id))
        ),
        [hardware]
    )
    useEffect(()=>{
        if(historyOnly||!connectorIds.length||chargers.some(c=>!hardware[c.id]&&!hardwareErrors[c.id]))return
        const controller=new AbortController()
        const signal=controller.signal
        setRates({})
        async function load(){
            for(let i=0;i<connectorIds.length;i+=4){
                if(signal.aborted)return
                const result=await Promise.all(
                    connectorIds.slice(i,i+4).map(async id=>({
                        id,
                        rate:await effectiveRate(token,id,signal)
                    }))
                )
                if(signal.aborted)return
                setRates(old=>({
                    ...old,
                    ...Object.fromEntries(
                        result.map(r=>[r.id,r.rate])
                    )
                }))
            }
        }
        void load()
        return()=>controller.abort()
    },[token,connectorIds,rateRefresh,historyOnly,chargers,hardware,hardwareErrors])
    const types=useMemo(
        ()=>[...new Set(
            Object.values(hardware).flatMap(h=>
                h.evses.flatMap(e=>
                    e.connectors.map(c=>c.connector_type)
                )
            ).filter(Boolean)
        )].sort(),
        [hardware]
    )
    function matches(c:Connector){
        if(typeFilter&&c.connector_type!==typeFilter)
            return false
        if(statusFilter==='all')return true
        const r=rates[c.id]
        if(!r||r.kind!=='ready')
            return statusFilter==='unavailable'
        if(statusFilter==='missing')
            return !r.data.available
        if(statusFilter==='direct')
            return r.data.tariff?.source_type==='connector'
        return false
    }
    const groups=stations.filter(s=>
        !stationFilter||s.id===stationFilter
    ).filter(s=>
        !search.trim()||
        visibleChargers.some(c=>c.station_id===s.id)||
        [s.station_code,s.station_name].some(v=>
            String(v??'').toLowerCase().includes(
                search.trim().toLowerCase()
            )
        )
    )
    function toggleCollapse(key:string){
        setCollapsed(old=>{
            const next=new Set(old)
            if(next.has(key))next.delete(key)
            else next.add(key)
            return next
        })
    }
    function open(scope:Scope,id:string,label:string){
        if(scope!=='connector'&&!historyOnly)return
        if(busy||editor)return
        setEditor({scope,id,label})
    }
    function clearFilters(){
        setStationFilter('')
        setSearch('')
        setTypeFilter('')
        setStatusFilter('all')
    }
    function matchingConnectorIds(c:Charger):string[]{
        return hardware[c.id]?.evses.flatMap(e=>
            e.connectors.filter(matches).map(p=>p.id)
        )??[]
    }
    function groupButton(
        scope:Scope,
        id:string,
        label:string
    ):ReactNode{
        if(!historyOnly)return null

        return <button
            type="button"
            disabled={Boolean(editor)||busy}
            onClick={()=>open(scope,id,label)}
        >
            {t('History','မှတ်တမ်း')}
        </button>
    }
    function rateCell(c:Connector){
        const r=rates[c.id]
        if(!r)return <span>
            {t('Loading...','ရယူနေသည်...')}
        </span>
        if(r.kind==='error')return <span className="dg-gc-warning">
            {t('Unavailable','ရယူ၍မရပါ')}
        </span>
        if(!r.data.available||!r.data.tariff)
            return <span className="dg-gc-warning">
                {t('No effective tariff','သက်ရောက်နှုန်းထားမရှိပါ')}
            </span>
        const tariff=r.data.tariff
        return <>
            <strong className="dg-gc-rate">
                {rateLabel(tariff.price_per_kwh)}
                {' MMK/kWh'}
            </strong>
            
        </>
    }
    const orphanChargers=chargers.filter(
        c=>!stationMap.has(c.station_id)
    )
    const hardwarePending=chargers.some(c=>
        !hardware[c.id]&&!hardwareErrors[c.id]
    )
    function renderRateSummary(
        items:Charger[]
    ){
        const complete=items.every(c=>Boolean(hardware[c.id]))

        const ids=items.flatMap(c=>
            hardware[c.id]?.evses.flatMap(e=>
                e.connectors.map(p=>p.id)
            )??[]
        )

        const results=ids.map(id=>rates[id])

        const unresolved=results.some(
            r=>r?.kind!=='ready'
        )

        const values=results.flatMap(r=>
            r?.kind==='ready'&&r.data.tariff
                ?[Number(r.data.tariff.price_per_kwh)]
                :[]
        )

        const unique=[...new Set(values)]

        let label='—'
        let detail=t('Effective rates','သက်ရောက်နှုန်းထား')

        if(!complete||unresolved){
            detail=t(
                'Rate data incomplete',
                'နှုန်းထားအချက်အလက် မပြည့်စုံပါ'
            )
        }else if(!ids.length){
            detail=t(
                'No connectors',
                'ချိတ်ဆက်ပေါက်မရှိပါ'
            )
        }else if(!values.length){
            label=t('No Rate','နှုန်းမရှိပါ')
        }else if(
            unique.length>1||
            values.length!==ids.length
        ){
            label=t('Mixed Rates','နှုန်းထားအမျိုးမျိုး')
            detail=values.length+' / '+ids.length+' '+
                t('with rate','နှုန်းထားရှိသည်')
        }else{
            label=unique[0].toLocaleString('en-US')
            detail='MMK/kWh'
        }

        return <span className="dg-gc-r05-rate-summary">
            <strong>{label}</strong>
            <small>{detail}</small>
        </span>
    }

    const loadedCount=connectorIds.length
    const missingCount=connectorIds.filter(id=>{
        const r=rates[id]
        return r?.kind==='ready'&&!r.data.available
    }).length
    const unresolvedCount=connectorIds.filter(id=>
        rates[id]?.kind!=='ready'
    ).length
    const incomplete=loading||Boolean(error)||hardwarePending||
        Object.keys(hardwareErrors).length>0||orphanChargers.length>0
    const modalOpen=Boolean(editor)

    return <section className="dg-gc dg-gc-r03" data-drawer-open={modalOpen}>
        <header className="dg-gc-heading">
            <div>
                <h2>{historyOnly
                    ?t('Assignment History','နှုန်းထားမှတ်တမ်း')
                    :t('Rate Assignments','အားသွင်းနှုန်းထား သတ်မှတ်မှု')}
                </h2>
                <p>
                    {t(
                        'Manage charging rates across your network',
                        'အားသွင်းကွန်ရက်၏ နှုန်းထားများ စီမံရန်'
                    )}
                </p>
            </div>
            <button type="button"
                disabled={Boolean(editor)||busy||loading}
                onClick={()=>{
                    refresh()
                }}>
                {t('Refresh','ပြန်လည်ရယူရန်')}
            </button>
        </header>
        <div className="dg-gc-filters">
            <input
                type="search"
                value={search}
                disabled={Boolean(editor)||busy}
                placeholder={t(
                    'Search station or charger...',
                    'စခန်း သို့မဟုတ် စက် ရှာရန်...'
                )}
                onChange={e=>{
                    setSearch(e.target.value)
                }}
            />
            <select
                value={stationFilter}
                disabled={Boolean(editor)||busy}
                onChange={e=>{
                    setStationFilter(e.target.value)
                }}
            >
                <option value="">
                    {t('All Stations','စခန်းအားလုံး')}
                </option>
                {stations.map(s=>
                    <option key={s.id} value={s.id}>
                        {s.station_code} — {s.station_name}
                    </option>
                )}
            </select>
            <select
                value={typeFilter}
                disabled={Boolean(editor)||busy}
                onChange={e=>{
                    setTypeFilter(e.target.value)
                }}
            >
                <option value="">
                    {t('All Connector Types','ပေါက်အမျိုးအစားအားလုံး')}
                </option>
                {types.map(x=>
                    <option key={x} value={x}>{x}</option>
                )}
            </select>
            {!historyOnly&&<select
                value={statusFilter}
                disabled={Boolean(editor)||busy}
                onChange={e=>{
                    setStatusFilter(e.target.value)
                }}
            >
                <option value="all">
                    {t('All Tariff Sources','နှုန်းထားအားလုံး')}
                </option>
                <option value="direct">
                    {t('With Rate','နှုန်းထားရှိသည်')}
                </option>
                
                <option value="missing">
                    {t('No Rate','နှုန်းထားမရှိ')}
                </option>
                <option value="unavailable">
                    {t('Unavailable / Loading','မရရှိသေးသောနှုန်းထား')}
                </option>
            </select>}
            <button type="button"
                disabled={Boolean(editor)||busy}
                onClick={clearFilters}>
                {t('Reset','မူလအတိုင်း')}
            </button>
        </div>
        {!historyOnly&&<div className="dg-gc-metrics">
            {[
                {
                    label:t('Stations','စခန်းများ'),
                    value:loading||error?'—':stations.length,
                    note:t('Network inventory','ကွန်ရက်စာရင်း')
                },
                {
                    label:t('Chargers','အားသွင်းစက်များ'),
                    value:loading||error?'—':chargers.length,
                    note:t('Network inventory','ကွန်ရက်စာရင်း')
                },
                {
                    label:t('Connectors','ချိတ်ဆက်ပေါက်များ'),
                    value:incomplete?'—':loadedCount,
                    note:incomplete
                        ?t('Inventory incomplete','စာရင်းမပြည့်စုံသေးပါ')
                        :t('Mapped connectors','ချိတ်ဆက်ပေါက်စာရင်း')
                },
                {
                    label:t('Without Rate','နှုန်းထားမရှိသောပေါက်'),
                    value:incomplete||unresolvedCount?'—':missingCount,
                    note:incomplete||unresolvedCount
                        ?t('Checking rates','နှုန်းထားစစ်ဆေးနေသည်')
                        :t('No effective rate','သက်ရောက်နှုန်းမရှိပါ')
                }
            ].map((item,index)=>
                <article key={item.label}
                    className={'dg-gc-metric metric-'+index}>
                    <span>{item.label}</span>
                    <strong>{item.value}</strong>
                    <small>{item.note}</small>
                </article>
            )}
        </div>}
        <div className="dg-gc-visible-summary">
            {groups.length} {t('stations','စခန်းများ')}
            {' · '}
            {visibleChargers.length} {t('chargers','စက်များ')}
            {' · '}
            {visibleChargers.reduce((n,c)=>n+matchingConnectorIds(c).length,0)}
            {' '}
            {t('matching connectors','ကိုက်ညီသောပေါက်များ')}
        </div>
        {loading&&<p role="status">
            {t('Loading inventory...','စာရင်းရယူနေသည်...')}
        </p>}
        {error&&<p role="alert" className="dg-gc-warning">
            {error}
        </p>}
        {!loading&&!error&&hardwarePending&&
            <p role="status">
                {t(
                    'Loading EVSE and connector groups...',
                    'EVSE နှင့် ပေါက်စာရင်း ရယူနေသည်...'
                )}
            </p>
        }
        {!loading&&!error&&orphanChargers.length>0&&
            <p role="alert" className="dg-gc-warning">
                {t(
                    'Some chargers have no matching station in the loaded inventory.',
                    'အချို့စက်များ၏ စခန်းအချက်အလက် မကိုက်ညီပါ။'
                )}
            </p>
        }
        {!loading&&!error&&groups.map(station=>{
            const children=visibleChargers.filter(
                c=>c.station_id===station.id
            )
            const stationKey='station:'+station.id
            return <section
                key={station.id}
                className="dg-gc-station"
            >
                <header className="dg-gc-station-header">
                    
                    <button type="button"
                        className="dg-gc-expand"
                        aria-expanded={!isCollapsed(stationKey)}
                        onClick={()=>toggleCollapse(stationKey)}>
                        {isCollapsed(stationKey)?'▸':'▾'}
                    </button>
                    <div className="dg-gc-title">
                        <strong>{station.station_code}</strong>
                        <span>{station.station_name}</span>
                        <small>
                            {children.length} {t('Chargers','စက်များ')}
                        </small>
                    </div>
                    {!historyOnly&&renderRateSummary(
                        chargers.filter(c=>
                            c.station_id===station.id
                        )
                    )}
                    {groupButton(
                        'station',
                        station.id,
                        station.station_code+' — '+station.station_name
                    )}
                </header>
                {!isCollapsed(stationKey)&&
                    <div className="dg-gc-station-body">
                    {!children.length&&<p>
                        {t('No chargers found.','စက်စာရင်းမရှိပါ။')}
                    </p>}
                    {children.map(charger=>{
                        const h=hardware[charger.id]
                        const chargerKey='charger:'+charger.id
                        return <section
                            key={charger.id}
                            className="dg-gc-charger"
                        >
                            <header className="dg-gc-charger-header">
                                
                                <button type="button"
                                    className="dg-gc-expand"
                                    aria-expanded={!isCollapsed(chargerKey)}
                                    onClick={()=>toggleCollapse(chargerKey)}>
                                    {isCollapsed(chargerKey)?'▸':'▾'}
                                </button>
                                <div className="dg-gc-title">
                                    <strong>{charger.charger_code}</strong>
                                    {charger.charger_name&&
                                        <span>{charger.charger_name}</span>}
                                    {h&&<small>
                                        {h.evses.length} EVSE
                                        {' · '}
                                        {h.evses.reduce(
                                            (n,e)=>n+e.connectors.length,0
                                        )}
                                        {' Connectors'}
                                    </small>}
                                </div>
                                {!historyOnly&&renderRateSummary([charger])}
                                {groupButton(
                                    'charger',
                                    charger.id,
                                    charger.charger_code
                                )}
                            </header>
                            {!isCollapsed(chargerKey)&&<>
                                {hardwareErrors[charger.id]&&
                                    <p role="alert" className="dg-gc-warning">
                                        {hardwareErrors[charger.id]}
                                    </p>
                                }
                                {!h&&!hardwareErrors[charger.id]&&
                                    <p className="dg-gc-message">
                                        {t('Loading hardware...','စက်အချက်အလက်ရယူနေသည်...')}
                                    </p>
                                }
                                {h&&!h.evses.length&&
                                    <p className="dg-gc-message">
                                        {t('No EVSE found.','EVSE မရှိပါ။')}
                                    </p>
                                }
                                {h?.evses.map(evse=>{
                                    const ports=evse.connectors.filter(matches)
                                    const evseKey='evse:'+evse.id
                                    return <section
                                        key={evse.id}
                                        className="dg-gc-evse"
                                    >
                                        <header className="dg-gc-evse-header">
                                            
                                            <button type="button"
                                                className="dg-gc-expand"
                                                aria-expanded={!isCollapsed(evseKey)}
                                                onClick={()=>toggleCollapse(evseKey)}>
                                                {isCollapsed(evseKey)?'▸':'▾'}
                                            </button>
                                            <strong>EVSE {evse.number}</strong>
                                            <small>
                                                {ports.length} / {evse.connectors.length}
                                                {' Connectors'}
                                            </small>
                                        </header>
                                        {!isCollapsed(evseKey)&&
                                            <div className="dg-gc-table-wrap">
                                            <table>
                                                <thead>
                                                    <tr>
                                                        
                                                        <th>{t('Connector','ချိတ်ဆက်ပေါက်')}</th>
                                                        <th>{t('Type','အမျိုးအစား')}</th>
                                                        <th>{t('Power','ပါဝါ')}</th>
                                                        {!historyOnly&&<>
                                                            <th>{t('Rate','နှုန်းထား')}</th>
                                                        </>}
                                                        <th>{t('Action','လုပ်ဆောင်ချက်')}</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {ports.map(connector=>
                                                        <tr key={connector.id}
    className="dg-gc-r05-connector">
                                                            
                                                            <td>
                                                                <strong>
                                                                    Connector {connector.connector_number}
                                                                </strong>
                                                            </td>
                                                            <td>
                                                                {connector.connector_type||'—'}
                                                            </td>
                                                            <td>
                                                                {connector.power_kw
                                                                    ?connector.power_kw+' kW'
                                                                    :'—'}
                                                            </td>
                                                            {!historyOnly&&<>
                                                                <td>{rateCell(connector)}</td>
                                                            </>}
                                                            <td>
                                                                <button
                                                                    type="button"
                                                                    disabled={Boolean(editor)||busy}
                                                                    onClick={()=>open(
                                                                        'connector',
                                                                        connector.id,
                                                                        charger.charger_code+
                                                                        ' / EVSE '+evse.number+
                                                                        ' / Connector '+connector.connector_number
                                                                    )}
                                                                >
                                                                    {historyOnly
                                                                        ?t('History','မှတ်တမ်း')
                                                                        :editable
                                                                            ?t('Set Rate','နှုန်းထားသတ်မှတ်ရန်')
                                                                            :t('View','ကြည့်ရန်')}
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    )}
                                                </tbody>
                                            </table>
                                            {!ports.length&&
                                                <p className="dg-gc-message">
                                                    {t(
                                                        'No matching connectors.',
                                                        'ကိုက်ညီသောပေါက် မရှိပါ။'
                                                    )}
                                                </p>
                                            }
                                            </div>
                                        }
                                    </section>
                                })}
                            </>}
                        </section>
                    })}
                    </div>
                }
            </section>
        })}
        {!loading&&!error&&!groups.length&&
            <p>{t('No stations found.','စခန်းစာရင်းမတွေ့ပါ။')}</p>
        }
        {editor&&<div className="dg-gc-editor-backdrop">
            <section
                className="dg-gc-editor"
                role="dialog"
                aria-modal="true"
                aria-label={editor.label}
            >
                <header className="dg-gc-heading">
                    <h3>{editor.label}</h3>
                    <button type="button"
                        disabled={busy}
                        onClick={()=>setEditor(null)}>
                        {t('Close','ပိတ်ရန်')}
                    </button>
                </header>
                <TariffAssignmentPanel
                    key={editor.scope+':'+editor.id}
                    scope={editor.scope}
                    id={editor.id}
                    label={editor.label}
                    token={token}
                    my={my}
                    permissions={permissions}
                    readOnly={historyOnly}
                    historyOnly={historyOnly}
                    onBusyChange={setBusy}
                    onChanged={()=>{
                        setRateRefresh(x=>x+1)
                    }}
                />
            </section>
        </div>}
    </section>
}