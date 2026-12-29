import {useEffect,useState} from 'react'
import {
    Zap,
    CheckCircle,
    Power,
    Wrench,
    RefreshCw,
    Pencil, ChevronDown, ChevronRight, Eye, PowerOff
} from 'lucide-react'

import ChargerConfigurationForm from './ChargerConfigurationForm'
import EditChargerLoader from './EditChargerLoader'
import ChargerDetailsModal from './ChargerDetailsModal'
import ChargerStatusDialog,{type ManualStatus} from './ChargerStatusDialog'
import './charger-configuration.css'

type Props = {
    roles:string[]
    permissions:string[]
    token:string
    my:boolean
}

type Charger = {
    id:string
    station_id:string
    station_code:string
    station_name:string
    charger_code:string
    charger_name:string
    vendor:string|null
    model:string|null
    serial_number:string|null
    ocpp_version:string
    max_power_kw:string|number
    manual_status:string
    connection_status?:string|null
    evse_count:string|number
    connector_count:string|number
}

type Station = {
    id:string
    station_code:string
    station_name:string
}

type Summary = {
    total:number
    enabled:number
    disabled:number
    maintenance:number
}

type ListResult = {
    items:Charger[]
    total:number
    summary:Summary
}

const PAGE_SIZE = 10
const FETCH_SIZE = 100

async function readApi<T>(
    token:string,
    path:string,
    signal:AbortSignal
):Promise<T>{
    const response = await fetch('/api/v1'+path,{
        headers:{
            Authorization:'Bearer '+token,
            Accept:'application/json'
        },
        credentials:'same-origin',
        cache:'no-store',
        signal
    })

    const json = await response.json()

    if(!response.ok || json.success === false){
        throw new Error(String(response.status))
    }

    return (json.data ?? json) as T
}

export default function ChargerPage({token,my,roles,permissions}:Props){

    const t = (en:string,mm:string) => my ? mm : en

    const [creating,setCreating] = useState(false)
    const [editing,setEditing] = useState<Charger|null>(null)
    // DGCHARGE_DETAILS_VIEW_V1
    const [viewing,setViewing] = useState<Charger|null>(null)
    const canViewDetails = roles.includes('root_admin') &&
        ['charger.view','evse.view','connector.view']
            .every(p=>permissions.includes(p))
    // DGCHARGE_STATUS_ACTIVATION_V1
    const [statusAction,setStatusAction]=useState<{
        charger:Charger
        target:ManualStatus
    }|null>(null)

    // DGCHARGE_STATUS_ACTIONS_V1
    const canManageStatus = roles.includes('root_admin') &&
        ['charger.view','charger.update']
            .every(p=>permissions.includes(p))

    const canEdit = roles.includes('root_admin') &&
        ['charger.view','charger.update','evse.view','connector.view']
            .every(p=>permissions.includes(p))
    const canCreate = roles.includes('root_admin') && ['charger.create','charger.update','evse.create','connector.create'].every(p=>permissions.includes(p))
    const [rows,setRows] = useState<Charger[]>([])
    const [stations,setStations] = useState<Station[]>([])
    const [summary,setSummary] = useState<Summary>()

    const [collapsed,setCollapsed] = useState<Set<string>>(new Set())
    const [page,setPage] = useState(1)

    const [search,setSearch] = useState('')
    const [query,setQuery] = useState('')

    const [stationFilter,setStationFilter] = useState('')
    const [protocolFilter,setProtocolFilter] = useState('')
    const [statusFilter,setStatusFilter] = useState('')

    const [revision,setRevision] = useState(0)
    const [loading,setLoading] = useState(true)
    const [stationLoading,setStationLoading] = useState(true)

    const [error,setError] = useState('')
    const [stationError,setStationError] = useState(false)

    useEffect(()=>{
        const timer = window.setTimeout(()=>{
            setPage(1)
            setQuery(search.trim())
        },300)

        return ()=>window.clearTimeout(timer)
    },[search])

    useEffect(()=>{
        const controller = new AbortController()
        let live = true

        setStationLoading(true)
        setStationError(false)

        async function loadStations(){
            const result:Station[] = []
            let currentPage = 1

            while(true){
                const params = new URLSearchParams({
                    page:String(currentPage),
                    limit:'100'
                })

                const data = await readApi<{
                    items:Station[]
                    total:number
                }>(
                    token,
                    '/stations?'+params,
                    controller.signal
                )

                result.push(...data.items)

                if(
                    result.length >= data.total ||
                    data.items.length === 0
                ){
                    break
                }

                currentPage++
            }

            if(live){
                setStations(result)
            }
        }

        loadStations()
            .catch(()=>{
                if(live){
                    setStations([])
                    setStationError(true)
                }
            })
            .finally(()=>{
                if(live){
                    setStationLoading(false)
                }
            })

        return ()=>{
            live = false
            controller.abort()
        }

    },[token,revision])

    useEffect(()=>{
        const controller = new AbortController()
        let live = true

        setLoading(true)
        setError('')

        const params = new URLSearchParams({
            page:"1",
            limit:String(FETCH_SIZE)
        })

        if(query){
            params.set('search',query)
        }

        if(stationFilter){
            params.set('station_id',stationFilter)
        }

        if(protocolFilter){
            params.set('ocpp_version',protocolFilter)
        }

        if(statusFilter){
            params.set('status',statusFilter)
        }

        async function loadChargers(){
            const all = new Map<string,Charger>()
            let first:ListResult|undefined
            for(let n=1;n<=10000;n++){
                params.set('page',String(n))
                const data=await readApi<ListResult>(token,'/chargers?'+params,controller.signal)
                first ??= data
                for(const c of data.items)all.set(c.id,c)
                if(n*FETCH_SIZE>=data.total){
                    if(all.size!==data.total)throw new Error('Inventory changed; refresh')
                    if(live){setRows([...all.values()]);setSummary(first.summary)}
                    return
                }
                if(!data.items.length)throw new Error('Incomplete inventory')
            }
            throw new Error('Inventory limit exceeded')
        }
        loadChargers()
        .catch(err=>{
            if(!live)return

            setRows([])
            setSummary(undefined)
            setError(String(err.message))
        })
        .finally(()=>{
            if(live)setLoading(false)
        })

        return ()=>{
            live = false
            controller.abort()
        }

    },[
        token,
        query,
        stationFilter,
        protocolFilter,
        statusFilter,
        revision
    ])

    function openStatus(c:Charger,target:ManualStatus){
        if(
            !canManageStatus||
            loading||
            creating||
            editing||
            viewing||
            statusAction||
            !['enabled','disabled','maintenance'].includes(c.manual_status)||
            c.manual_status===target
        )return

        setStatusAction({charger:c,target})
    }

    function resetFilters(){
        setSearch('')
        setQuery('')
        setStationFilter('')
        setProtocolFilter('')
        setStatusFilter('')
        setPage(1)
    }

    function statusLabel(status:string){
        switch(status){
            case 'enabled':
                return t('Enabled','ဖွင့်ထားသည်')

            case 'disabled':
                return t('Disabled','ပိတ်ထားသည်')

            case 'maintenance':
                return t('Maintenance','ပြုပြင်နေသည်')

            default:
                return status || '—'
        }
    }

    function statusClass(status:string){
        if(status==='enabled')return 'active'
        if(status==='disabled')return 'inactive'
        return 'maintenance'
    }

    function powerLabel(value:string|number){
        const n = Number(value)

        return Number.isFinite(n)
            ? n.toLocaleString('en-US',{
                maximumFractionDigits:3
            })+' kW'
            : '—'
    }

    const stats = [
        {
            label:t('Total Chargers','အားသွင်းစက်စုစုပေါင်း'),
            value:summary?.total,
            Icon:Zap
        },
        {
            label:t('Enabled','ဖွင့်ထားသည်'),
            value:summary?.enabled,
            Icon:CheckCircle
        },
        {
            label:t('Disabled','ပိတ်ထားသည်'),
            value:summary?.disabled,
            Icon:Power
        },
        {
            label:t('Maintenance','ပြုပြင်နေသည်'),
            value:summary?.maintenance,
            Icon:Wrench
        }
    ]

    const columns = [
        'No.',
        t('Charger Code','စက်ကုဒ်'),
        t('Charger Name','စက်အမည်'),
        'OCPP',
        t('Power','ပါဝါ'),
        'EVSEs',
        t('Connectors','ချိတ်ဆက်ပေါက်များ'),
        t('Manual Status','စီမံမှု အခြေအနေ'),
        t('OCPP Connection','OCPP ချိတ်ဆက်မှု'),
        ...((canEdit||canViewDetails||canManageStatus)?[t('Actions','လုပ်ဆောင်ချက်များ')]:[])
    ]

    const grouped = new Map<string,Charger[]>()
    for(const c of rows){
        const group=grouped.get(c.station_id)??[]
        group.push(c)
        grouped.set(c.station_id,group)
    }
    const groups=[...grouped.entries()].sort((a,b)=>a[1][0].station_code.localeCompare(b[1][0].station_code,undefined,{numeric:true})||a[0].localeCompare(b[0]))
    const total=groups.length
    const maxPage=Math.max(1,Math.ceil(total/PAGE_SIZE))
    useEffect(()=>{if(!loading&&page>maxPage)setPage(maxPage)},[loading,page,maxPage])
    function toggleGroup(id:string){setCollapsed(old=>{const next=new Set(old);if(next.has(id))next.delete(id);else next.add(id);return next})}

    const errorLabel =
        error==='401'
        ? t(
            'Session expired. Please sign in again.',
            'Session သက်တမ်းကုန်ပါပြီ။ ပြန်လည်ဝင်ရောက်ပါ။'
        )
        : error==='403'
        ? t(
            'You do not have permission to view chargers.',
            'အားသွင်းစက်များ ကြည့်ရှုခွင့်မရှိပါ။'
        )
        : t(
            'Unable to load chargers.',
            'အားသွင်းစက်စာရင်း ရယူ၍မရပါ။'
        )

    return (
        <section className="iam-catalog dg-user-management">

            <div className="iam-stats">
                {stats.map(({label,value,Icon})=>(
                    <article key={label}>
                        <span className="iam-stat-icon">
                            <Icon/>
                        </span>
                        <div>
                            <span>{label}</span>
                            <b>{loading?'—':value??'—'}</b>
                        </div>
                    </article>
                ))}
            </div>

            <header className="dg-user-toolbar">

                <input
                    type="search"
                    maxLength={200}
                    aria-label={t(
                        'Search chargers',
                        'အားသွင်းစက်ရှာရန်'
                    )}
                    placeholder={t(
                        'Search chargers...',
                        'အားသွင်းစက်ရှာရန်...'
                    )}
                    value={search}
                    onChange={e=>setSearch(e.target.value)}
                />

                <select
                    aria-label={t('Station','စခန်း')}
                    value={stationFilter}
                    disabled={stationLoading||stationError}
                    onChange={e=>{
                        setStationFilter(e.target.value)
                        setPage(1)
                    }}
                >
                    <option value="">
                        {stationLoading
                            ? t('Loading stations...','စခန်းစာရင်း ရယူနေသည်...')
                            : t('All Stations','စခန်းအားလုံး')
                        }
                    </option>

                    {stations.map(s=>(
                        <option key={s.id} value={s.id}>
                            {s.station_code} — {s.station_name}
                        </option>
                    ))}
                </select>

                <select
                    aria-label="OCPP Protocol"
                    value={protocolFilter}
                    onChange={e=>{
                        setProtocolFilter(e.target.value)
                        setPage(1)
                    }}
                >
                    <option value="">
                        {t('All Protocols','Protocol အားလုံး')}
                    </option>
                    <option value="1.6J">OCPP 1.6J</option>
                    <option value="2.0.1">OCPP 2.0.1</option>
                </select>

                <select
                    aria-label={t('Status','အခြေအနေ')}
                    value={statusFilter}
                    onChange={e=>{
                        setStatusFilter(e.target.value)
                        setPage(1)
                    }}
                >
                    <option value="">
                        {t('All Statuses','အခြေအနေအားလုံး')}
                    </option>
                    <option value="enabled">
                        {statusLabel('enabled')}
                    </option>
                    <option value="disabled">
                        {statusLabel('disabled')}
                    </option>
                    <option value="maintenance">
                        {statusLabel('maintenance')}
                    </option>
                </select>

                <button
                    type="button"
                    onClick={resetFilters}
                >
                    {t('Reset','ပြန်သတ်မှတ်ရန်')}
                </button>

                <button
                    type="button"
                    disabled={loading||stationLoading}
                    onClick={()=>setRevision(v=>v+1)}
                >
                    <RefreshCw size={18}/>
                    {t('Refresh','ပြန်လည်ရယူရန်')}
                </button>

            {canCreate&&<button className="iam-primary" type="button" disabled={stationLoading||stationError||!stations.length} onClick={()=>setCreating(true)}>+ {t('Add Charger','အားသွင်းစက် ထည့်ရန်')}</button>}
            </header>

            {stationError&&(
                <p role="alert">
                    {t(
                        'Station filter unavailable. Click Refresh to retry.',
                        'စခန်းစာရင်း ရယူ၍မရပါ။ Refresh ပြန်နှိပ်ပါ။'
                    )}
                </p>
            )}

            {error&&(
                <p role="alert">{errorLabel}</p>
            )}

            {loading&&(
                <p role="status">
                    {t('Loading...','ရယူနေသည်...')}
                </p>
            )}

            {!loading&&!error&&<div className="dg-station-groups">
                <div className="dg-group-controls">
                    <button type="button" onClick={()=>setCollapsed(new Set())}>{t('Expand all','အားလုံးဖွင့်ရန်')}</button>
                    <button type="button" onClick={()=>setCollapsed(new Set(groups.map(([id])=>id)))}>{t('Collapse all','အားလုံးပိတ်ရန်')}</button>
                </div>
                {groups.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE).map(([id,items])=>(
                    <article className="dg-station-group" key={id}>
                        <button type="button" className="dg-station-heading" aria-expanded={!collapsed.has(id)} onClick={()=>toggleGroup(id)}>
                            {collapsed.has(id)?<ChevronRight size={18}/>:<ChevronDown size={18}/>}
                            <strong>{items[0].station_code} — {items[0].station_name}</strong>
                            <span className="dg-station-counts">
    {items.length} {t('Chargers','အားသွင်းစက်')}
    {' · '}
    {items.reduce((n,c)=>n+Number(c.evse_count??0),0)} EVSEs
    {' · '}
    {items.reduce((n,c)=>n+Number(c.connector_count??0),0)} {t('Connectors','ချိတ်ဆက်ပေါက်များ')}
</span>
                        </button>
                        {!collapsed.has(id)&&<div className="iam-table-wrap dg-compact-chargers"><table>
                            <thead><tr>{columns.map(column=><th key={column}>{column}</th>)}</tr></thead>
                            <tbody>{items.map((c,i)=><tr key={c.id}>
                                <td>{i+1}</td><td>{c.charger_code}</td><td>{c.charger_name}</td>
                                <td>{c.ocpp_version||'—'}</td><td>{powerLabel(c.max_power_kw)}</td>
                                <td>{c.evse_count??'—'}</td><td>{c.connector_count??'—'}</td>
                                <td><span className={'user-state '+statusClass(c.manual_status)}>{statusLabel(c.manual_status)}</span></td>
                                <td>
                                    <span className={
                                        'dg-ocpp-connection '+
                                        (c.connection_status==='connected'
                                            ?'connected'
                                            :c.connection_status==='disconnected'
                                                ?'disconnected'
                                                :'unknown')
                                    }>
                                        <i aria-hidden="true"/>
                                        {c.connection_status==='connected'
                                            ?t('Online','ချိတ်ဆက်ထားသည်')
                                            :c.connection_status==='disconnected'
                                                ?t('Offline','ချိတ်ဆက်မထားပါ')
                                                :t('Unknown','မသိရသေးပါ')}
                                    </span>
                                </td>
                                {(canEdit||canViewDetails||canManageStatus)&&<td><div className="dg-direct-actions">
    {canViewDetails&&<button
        type="button"
        className="dg-action-button dg-action-view"
        title={t('View Charger','အားသွင်းစက် ကြည့်ရန်')}
        aria-label={t('View Charger','အားသွင်းစက် ကြည့်ရန်')+' '+c.charger_code}
        disabled={creating||!!editing||!!viewing||!!statusAction}
        onClick={()=>setViewing(c)}
    >
        <Eye size={16}/>
    </button>}
    {canEdit&&<button
        type="button"
        className="dg-action-button dg-action-edit"
        title={t('Edit Charger','စက်အချက်အလက် ပြင်ရန်')}
        aria-label={t('Edit Charger','စက်အချက်အလက် ပြင်ရန်')+' '+c.charger_code}
        disabled={creating||!!editing||!!viewing||!!statusAction}
        onClick={()=>setEditing(c)}
    >
        <Pencil size={16}/>
    </button>}

    {canManageStatus&&<>
        <button
            type="button"
            className={
                'dg-action-button dg-action-power '+
                (c.manual_status==='enabled'
                    ?'dg-action-disable'
                    :'dg-action-enable')
            }
            title={
                c.manual_status==='enabled'
                    ?t('Disable Charger','အားသွင်းစက် ပိတ်ရန်')
                    :t('Enable Charger','အားသွင်းစက် ဖွင့်ရန်')
            }
            aria-label={
                (c.manual_status==='enabled'
                    ?t('Disable Charger','အားသွင်းစက် ပိတ်ရန်')
                    :t('Enable Charger','အားသွင်းစက် ဖွင့်ရန်'))
                +' '+c.charger_code
            }
            disabled={
                loading||creating||!!editing||!!viewing||
                !!statusAction||
                !['enabled','disabled','maintenance'].includes(c.manual_status)
            }
            onClick={()=>openStatus(
                c,
                c.manual_status==='enabled'?'disabled':'enabled'
            )}
        >
            <Power size={16}/>
        </button>

        <button
            type="button"
            className="dg-action-button dg-action-maintenance"
            title={
                c.manual_status==='maintenance'
                    ?t('Already in Maintenance','ပြုပြင်ထိန်းသိမ်းနေပြီးသား')
                    :t('Set Maintenance','ပြုပြင်ထိန်းသိမ်းမှု သတ်မှတ်ရန်')
            }
            aria-label={
                t('Set Maintenance','ပြုပြင်ထိန်းသိမ်းမှု သတ်မှတ်ရန်')
                +' '+c.charger_code
            }
            disabled={
                loading||creating||!!editing||!!viewing||
                !!statusAction||
                !['enabled','disabled'].includes(c.manual_status)
            }
            onClick={()=>openStatus(c,'maintenance')}
        >
            <Wrench size={16}/>
        </button>

        {c.manual_status==='maintenance'&&<button
            type="button"
            className="dg-action-button dg-action-power dg-action-disable"
            title={t('Disable Charger','အားသွင်းစက် ပိတ်ရန်')}
            aria-label={
                t('Disable Charger','အားသွင်းစက် ပိတ်ရန်')
                +' '+c.charger_code
            }
            disabled={
                loading||creating||!!editing||!!viewing||
                !!statusAction
            }
            onClick={()=>openStatus(c,'disabled')}
        >
            <PowerOff size={16}/>
        </button>}
    </>}

</div></td>}
                            </tr>)}</tbody>
                        </table></div>}
                    </article>
                ))}
                {!groups.length&&<p>{t('No chargers found.','အားသွင်းစက် မတွေ့ပါ။')}</p>}
            </div>}

            <footer className="iam-pagination">
                <span>
                    {t('Stations','စခန်းများ')}: {total} · {t('Chargers','အားသွင်းစက်များ')}: {rows.length}
                </span>

                <button
                    disabled={page<=1||loading}
                    onClick={()=>setPage(v=>v-1)}
                    aria-label={t('Previous page','ယခင်စာမျက်နှာ')}
                >
                    ←
                </button>

                {page} / {Math.max(
                    1,
                    Math.ceil(total/PAGE_SIZE)
                )}

                <button
                    disabled={page*PAGE_SIZE>=total||loading}
                    onClick={()=>setPage(v=>v+1)}
                    aria-label={t('Next page','နောက်စာမျက်နှာ')}
                >
                    →
                </button>
            </footer>

        {creating&&canCreate&&<ChargerConfigurationForm permissions={canViewDetails?permissions:[]} token={token} my={my} stations={stations} close={()=>setCreating(false)} saved={()=>{setCreating(false);resetFilters();setRevision(v=>v+1)}}/>}
        {statusAction&&<ChargerStatusDialog
            key={statusAction.charger.id+':'+statusAction.target}
            id={statusAction.charger.id}
            code={statusAction.charger.charger_code}
            initialStatus={statusAction.charger.manual_status}
            target={statusAction.target}
            token={token}
            my={my}
            allowed={canManageStatus}
            close={()=>setStatusAction(null)}
            refresh={()=>setRevision(v=>v+1)}
            changed={()=>{
                setStatusAction(null)
                setRevision(v=>v+1)
            }}
        />}
        {viewing&&canViewDetails&&<ChargerDetailsModal
            key={viewing.id}
            id={viewing.id}
            ocppPermissions={canViewDetails ? permissions : []}
            activityAllowed={canViewDetails&&permissions.includes('charger.audit.view')}
            token={token}
            my={my}
            stationCode={viewing.station_code}
            stationName={viewing.station_name}
            close={()=>setViewing(null)}
        />}
        {editing&&canEdit&&<EditChargerLoader
            key={editing.id}
            token={token}
            my={my}
            chargerId={editing.id}
            station={{
                id:editing.station_id,
                station_code:editing.station_code,
                station_name:editing.station_name
            }}
            permissions={permissions}
            close={()=>setEditing(null)}
            saved={()=>{setEditing(null);setRevision(v=>v+1)}}
        />}
        </section>
    )
}
