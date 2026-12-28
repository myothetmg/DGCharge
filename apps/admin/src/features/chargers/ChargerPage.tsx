import {useEffect,useState} from 'react'
import {
    Zap,
    CheckCircle,
    Power,
    Wrench,
    RefreshCw,
    Pencil
} from 'lucide-react'

import ChargerConfigurationForm from './ChargerConfigurationForm'
import EditChargerLoader from './EditChargerLoader'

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

const PAGE_SIZE = 20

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
    const canEdit = roles.includes('root_admin') &&
        ['charger.view','charger.update','evse.view','connector.view']
            .every(p=>permissions.includes(p))
    const canCreate = roles.includes('root_admin') && ['charger.create','charger.update','evse.create','connector.create'].every(p=>permissions.includes(p))
    const [rows,setRows] = useState<Charger[]>([])
    const [stations,setStations] = useState<Station[]>([])
    const [summary,setSummary] = useState<Summary>()

    const [total,setTotal] = useState(0)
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
            page:String(page),
            limit:String(PAGE_SIZE)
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

        readApi<ListResult>(
            token,
            '/chargers?'+params,
            controller.signal
        )
        .then(data=>{
            if(!live)return

            const maxPage = Math.max(
                1,
                Math.ceil(data.total/PAGE_SIZE)
            )

            if(page > maxPage){
                setPage(maxPage)
                return
            }

            setRows(data.items)
            setTotal(data.total)
            setSummary(data.summary)
        })
        .catch(err=>{
            if(!live)return

            setRows([])
            setTotal(0)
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
        page,
        query,
        stationFilter,
        protocolFilter,
        statusFilter,
        revision
    ])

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
        t('Station','စခန်း'),
        'OCPP',
        t('Power','ပါဝါ'),
        'EVSEs',
        t('Connectors','ချိတ်ဆက်ပေါက်များ'),
        t('Status','အခြေအနေ'),
        ...(canEdit?[t('Actions','လုပ်ဆောင်ချက်များ')]:[])
    ]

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

            <div className="iam-table-wrap">
                <table>
                    <thead>
                        <tr>
                            {columns.map(column=>(
                                <th key={column}>{column}</th>
                            ))}
                        </tr>
                    </thead>

                    <tbody>
                        {!loading&&!error&&rows.map((c,i)=>(
                            <tr key={c.id}>
                                <td>{(page-1)*PAGE_SIZE+i+1}</td>
                                <td>{c.charger_code}</td>
                                <td>{c.charger_name}</td>
                                <td>
                                    {c.station_name||c.station_code||'—'}
                                </td>
                                <td>{c.ocpp_version||'—'}</td>
                                <td>{powerLabel(c.max_power_kw)}</td>
                                <td>{c.evse_count??'—'}</td>
                                <td>{c.connector_count??'—'}</td>
                                <td>
                                    <span className={
                                        'user-state '+
                                        statusClass(c.manual_status)
                                    }>
                                        {statusLabel(c.manual_status)}
                                    </span>
                                </td>
                                {canEdit&&<td>
                                    <div className="iam-actions">
                                        <button type="button"
                                            title={t('Edit Charger','စက်အချက်အလက် ပြင်ရန်')}
                                            aria-label={t('Edit Charger','စက်အချက်အလက် ပြင်ရန်')+' '+c.charger_code}
                                            disabled={creating||!!editing}
                                            onClick={()=>setEditing(c)}>
                                            <Pencil size={18}/>
                                        </button>
                                    </div>
                                </td>}
                            </tr>
                        ))}

                        {!loading&&!error&&rows.length===0&&(
                            <tr>
                                <td colSpan={columns.length}>
                                    {t(
                                        'No chargers found.',
                                        'အားသွင်းစက် မတွေ့ပါ။'
                                    )}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            <footer className="iam-pagination">
                <span>
                    {t('Total','စုစုပေါင်း')}: {total}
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

        {creating&&canCreate&&<ChargerConfigurationForm token={token} my={my} stations={stations} close={()=>setCreating(false)} saved={()=>{setCreating(false);resetFilters();setRevision(v=>v+1)}}/>}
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