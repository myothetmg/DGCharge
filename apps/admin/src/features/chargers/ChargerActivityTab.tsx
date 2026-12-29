import {useEffect,useState} from 'react'
import './charger-activity.css'

// DGCHARGE_ACTIVITY_UI_V1

type ActivityType='metadata'|'hardware'|'status'
type Filter='all'|ActivityType
type Scalar=string|number|boolean|null

type Change={
    field:string
    previous:Scalar
    current:Scalar
    entity_type?:'evse'|'connector'|'mapping'
    entity_id?:string
    operation?:'added'|'removed'|'modified'
}

type Activity={
    id:string
    type:ActivityType
    action:string
    actor:{username:string|null}
    created_at:string
    changes:Change[]
}

type Summary={
    metadata:number
    hardware:number
    status:number
    total:number
}

type Payload={
    items:Activity[]
    summary:Summary
    pagination:{
        page:number
        limit:number
        total:number
        total_pages:number
    }
}

type Props={
    id:string
    token:string
    my:boolean
    allowed:boolean
}

const PAGE_SIZE=20

const TYPES:ActivityType[]=[
    'metadata','hardware','status'
]

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const metadataFields=[
    'charger_name',
    'vendor',
    'model',
    'serial_number',
    'installed_at',
    'max_power_kw'
]

const hardwareFields:Record<string,string[]>={
    evse:['existence','evse_number'],
    connector:[
        'existence',
        'connector_number',
        'connector_type',
        'power_type',
        'max_power_kw',
        'ocpp_connector_id'
    ],
    mapping:[
        'existence',
        'evse_id',
        'evse_connector_number'
    ]
}

function record(v:unknown):v is Record<string,unknown>{
    return v!==null &&
        typeof v==='object' &&
        !Array.isArray(v)
}

function count(v:unknown):v is number{
    return typeof v==='number' &&
        Number.isSafeInteger(v) &&
        v>=0
}

function scalar(v:unknown):v is Scalar{
    return v===null ||
        typeof v==='string' ||
        typeof v==='boolean' ||
        (typeof v==='number'&&Number.isFinite(v))
}

function keys(v:Record<string,unknown>,allowed:string[]){
    return Object.keys(v).every(k=>allowed.includes(k))
}

function validDate(v:string){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
    if(v.startsWith('0000-')) return false

    const date=new Date(v+'T00:00:00Z')

    return Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0,10)===v
}

function normalize(
    body:unknown,
    page:number,
    filter:Filter
):Payload{
    const fail=():never=>{
        throw new Error('INVALID_RESPONSE')
    }

    if(!record(body)||body.success!==true) return fail()

    const d=body.data

    if(!record(d)||!keys(d,[
        'items','summary','pagination'
    ])) return fail()

    const s=d.summary
    const p=d.pagination

    if(!record(s)||!record(p)||!Array.isArray(d.items)){
        return fail()
    }

    if(!keys(s,['metadata','hardware','status','total'])||
        !keys(p,['page','limit','total','total_pages'])){
        return fail()
    }

    if(!count(s.metadata)||
        !count(s.hardware)||
        !count(s.status)||
        !count(s.total)||
        !count(p.total)||
        !count(p.total_pages)){
        return fail()
    }

    if(
        s.total!==s.metadata+s.hardware+s.status||
        p.page!==page||
        p.limit!==PAGE_SIZE||
        p.total!==(filter==='all'?s.total:s[filter])||
        p.total_pages!==Math.ceil(p.total/PAGE_SIZE)
    ) return fail()

    const expectedLength=Math.max(
        0,
        Math.min(PAGE_SIZE,p.total-(page-1)*PAGE_SIZE)
    )

    if(d.items.length!==expectedLength) return fail()

    const ids=new Set<string>()

    for(const row of d.items){
        if(!record(row)||!keys(row,[
            'id','type','action','actor','created_at','changes'
        ])) return fail()

        if(
            typeof row.id!=='string'||
            !UUID.test(row.id)||
            ids.has(row.id)||
            !TYPES.includes(row.type as ActivityType)||
            (filter!=='all'&&row.type!==filter)||
            row.action!==`chargers.${row.type}.update`||
            typeof row.created_at!=='string'||
            !Number.isFinite(Date.parse(row.created_at))||
            !record(row.actor)||
            !keys(row.actor,['username'])||
            (
                row.actor.username!==null&&
                typeof row.actor.username!=='string'
            )||
            !Array.isArray(row.changes)
        ) return fail()

        ids.add(row.id)

        for(const c of row.changes){
            if(!record(c)||!keys(c,[
                'field','previous','current',
                'entity_type','entity_id','operation'
            ])) return fail()

            if(
                typeof c.field!=='string'||
                !scalar(c.previous)||
                !scalar(c.current)||
                c.previous===c.current
            ) return fail()

            if(row.type==='hardware'){
                if(
                    typeof c.entity_type!=='string'||
                    !Object.prototype.hasOwnProperty.call(
                        hardwareFields,c.entity_type
                    )||
                    !hardwareFields[c.entity_type].includes(c.field)||
                    typeof c.entity_id!=='string'||
                    !UUID.test(c.entity_id)||
                    !['added','removed','modified'].includes(
                        String(c.operation)
                    )
                ) return fail()
            }else{
                if(
                    c.entity_type!==undefined||
                    c.entity_id!==undefined||
                    c.operation!==undefined
                ) return fail()

                if(row.type==='metadata'&&
                    !metadataFields.includes(c.field)){
                    return fail()
                }

                if(row.type==='status'&&(
                    c.field!=='manual_status'||
                    !['enabled','disabled','maintenance'].includes(
                        String(c.previous)
                    )||
                    !['enabled','disabled','maintenance'].includes(
                        String(c.current)
                    )
                )) return fail()
            }
        }
    }

    return d as unknown as Payload
}

export default function ChargerActivityTab({
    id,token,my,allowed
}:Props){

    const t=(en:string,mm:string)=>my?mm:en

    const [draftType,setDraftType]=useState<Filter>('all')
    const [draftFrom,setDraftFrom]=useState('')
    const [draftTo,setDraftTo]=useState('')

    const [query,setQuery]=useState({
        type:'all' as Filter,
        from:'',
        to:'',
        page:1,
        revision:0
    })

    const [result,setResult]=useState<{
        id:string
        token:string
        key:string
        data:Payload
    }|null>(null)

    const [failure,setFailure]=useState<{
        id:string
        token:string
        key:string
        code:string
    }|null>(null)

    const [validation,setValidation]=useState('')

    const requestKey=JSON.stringify(query)

    const data=allowed&&
        result?.id===id&&
        result.token===token&&
        result.key===requestKey
        ?result.data:null

    const error=allowed&&
        failure?.id===id&&
        failure.token===token&&
        failure.key===requestKey
        ?failure.code:''

    const loading=allowed&&!data&&!error

    useEffect(()=>{
        setResult(null)
        setFailure(null)

        if(!allowed) return

        const controller=new AbortController()

        let alive=true
        let timedOut=false

        const timer=window.setTimeout(()=>{
            timedOut=true
            controller.abort()
        },15000)

        async function load(){
            try{
                const params=new URLSearchParams({
                    page:String(query.page),
                    limit:String(PAGE_SIZE),
                    type:query.type
                })

                if(query.from) params.set('from',query.from)
                if(query.to) params.set('to',query.to)

                const response=await fetch(
                    `/api/v1/chargers/${encodeURIComponent(id)}/activity?${params}`,
                    {
                        method:'GET',
                        headers:{
                            Authorization:`Bearer ${token}`
                        },
                        cache:'no-store',
                        redirect:'error',
                        signal:controller.signal
                    }
                )

                if(!response.ok){
                    throw new Error(`HTTP_${response.status}`)
                }

                const body:unknown=await response.json()

                const payload=normalize(
                    body,query.page,query.type
                )

                if(alive&&!controller.signal.aborted){
                    setResult({
                        id,token,
                        key:requestKey,
                        data:payload
                    })
                }

            }catch(e){
                if(!alive) return

                if(controller.signal.aborted&&!timedOut){
                    return
                }

                setFailure({
                    id,token,
                    key:requestKey,
                    code:timedOut?'TIMEOUT':
                        e instanceof Error?e.message:'UNKNOWN'
                })
            }finally{
                window.clearTimeout(timer)
            }
        }

        void load()

        return ()=>{
            alive=false
            window.clearTimeout(timer)
            controller.abort()
        }

    },[id,token,allowed,query,requestKey])

    function applyFilters(){
        if(
            (draftFrom&&!validDate(draftFrom))||
            (draftTo&&!validDate(draftTo))
        ){
            setValidation('INVALID_DATE')
            return
        }

        if(draftFrom&&draftTo&&draftFrom>draftTo){
            setValidation('DATE_ORDER')
            return
        }

        setValidation('')

        setQuery(q=>({
            type:draftType,
            from:draftFrom,
            to:draftTo,
            page:1,
            revision:q.revision+1
        }))
    }

    function resetFilters(){
        setDraftType('all')
        setDraftFrom('')
        setDraftTo('')
        setValidation('')

        setQuery(q=>({
            type:'all',
            from:'',
            to:'',
            page:1,
            revision:q.revision+1
        }))
    }

    function refresh(){
        setQuery(q=>({
            ...q,
            revision:q.revision+1
        }))
    }

    function pageTo(page:number){
        if(!data||loading||
            page<1||
            page>data.pagination.total_pages){
            return
        }

        setQuery(q=>({
            ...q,page,
            revision:q.revision+1
        }))
    }

    function typeLabel(type:Filter){
        switch(type){
            case 'metadata':
                return t('Metadata','အခြေခံအချက်အလက်')
            case 'hardware':
                return t('Hardware','စက်ဖွဲ့စည်းပုံ')
            case 'status':
                return t('Status','အခြေအနေ')
            default:
                return t('All Activities','မှတ်တမ်းအားလုံး')
        }
    }

    function fieldLabel(field:string){
        const labels:Record<string,[string,string]>={
            charger_name:['Charger Name','အားသွင်းစက်အမည်'],
            vendor:['Vendor','ထုတ်လုပ်သူ'],
            model:['Model','မော်ဒယ်'],
            serial_number:['Serial Number','စက်နံပါတ်'],
            installed_at:['Installation Date','တပ်ဆင်ရက်'],
            max_power_kw:['Maximum Power (kW)','အမြင့်ဆုံးစွမ်းအား (kW)'],
            manual_status:['Manual Status','စီမံမှုအခြေအနေ'],
            evse_number:['EVSE Number','EVSE နံပါတ်'],
            connector_number:['Connector Number','Connector နံပါတ်'],
            connector_type:['Connector Type','Connector အမျိုးအစား'],
            power_type:['Power Type','လျှပ်စစ်အမျိုးအစား'],
            ocpp_connector_id:['OCPP Connector ID','OCPP Connector ID'],
            evse_id:['EVSE ID','EVSE ID'],
            evse_connector_number:['EVSE Port Number','EVSE Port နံပါတ်'],
            existence:['Existence','ပါဝင်မှု']
        }

        const label=labels[field]

        return label?t(label[0],label[1]):field
    }

    function operationLabel(value:Change['operation']){
        if(value==='added') return t('Added','ထည့်သွင်း')
        if(value==='removed') return t('Removed','ဖယ်ရှား')
        return t('Modified','ပြင်ဆင်')
    }

    function display(value:Scalar,field:string){
        if(value===null||value==='') return '—'

        if(field==='manual_status'){
            if(value==='enabled') return t('Enabled','ဖွင့်ထားသည်')
            if(value==='disabled') return t('Disabled','ပိတ်ထားသည်')
            if(value==='maintenance') return t('Maintenance','ပြုပြင်ထိန်းသိမ်းမှု')
        }

        if(field==='existence'&&value==='present'){
            return t('Present','ပါဝင်သည်')
        }

        if(typeof value==='boolean'){
            return value?t('Yes','ရှိသည်'):t('No','မရှိပါ')
        }

        return String(value)
    }

    function dateTime(value:string){
        return new Intl.DateTimeFormat(
            my?'my-MM':'en-GB',
            {
                timeZone:'Asia/Yangon',
                year:'numeric',
                month:'short',
                day:'2-digit',
                hour:'2-digit',
                minute:'2-digit',
                second:'2-digit',
                hourCycle:'h23'
            }
        ).format(new Date(value))
    }

    function errorMessage(code:string){
        switch(code){
            case 'HTTP_401':
                return t(
                    'Session expired. Please sign in again.',
                    'Session သက်တမ်းကုန်ပါပြီ။ ပြန်လည်ဝင်ရောက်ပါ။'
                )
            case 'HTTP_403':
                return t(
                    'You do not have permission to view this history.',
                    'ဤမှတ်တမ်းကို ကြည့်ရှုခွင့်မရှိပါ။'
                )
            case 'HTTP_404':
                return t(
                    'Charger is no longer available.',
                    'အားသွင်းစက်ကို မတွေ့ရှိတော့ပါ။'
                )
            case 'HTTP_400':
                return t(
                    'Invalid activity filters.',
                    'မှတ်တမ်းစစ်ထုတ်မှု မမှန်ကန်ပါ။'
                )
            case 'TIMEOUT':
                return t(
                    'Request timed out. Please retry.',
                    'တောင်းဆိုမှု အချိန်ကျော်လွန်ပါသည်။ ထပ်မံကြိုးစားပါ။'
                )
            case 'INVALID_RESPONSE':
                return t(
                    'Activity response could not be verified.',
                    'မှတ်တမ်းအချက်အလက်ကို အတည်မပြုနိုင်ပါ။'
                )
            default:
                return t(
                    'Unable to load activity history. Please retry.',
                    'မှတ်တမ်းရယူ၍မရပါ။ ထပ်မံကြိုးစားပါ။'
                )
        }
    }

    if(!allowed){
        return <div className="dg-activity">
            <p className="dg-activity-message" role="status">
                {errorMessage('HTTP_403')}
            </p>
        </div>
    }

    return <section className="dg-activity" aria-busy={loading}>
        <div className="dg-activity-heading">
            <div>
                <h3>{t(
                    'Configuration Activity',
                    'ပြင်ဆင်မှု မှတ်တမ်း'
                )}</h3>
                <p>{t(
                    'Read-only configuration history',
                    'ကြည့်ရှုရန်သီးသန့် ပြင်ဆင်မှုမှတ်တမ်း'
                )}</p>
            </div>
            <button
                type="button"
                className="dg-activity-button"
                onClick={refresh}
                disabled={loading}
            >
                {t('Refresh','ပြန်လည်ရယူရန်')}
            </button>
        </div>

        <div className="dg-activity-summary">
            {TYPES.map(type=>
                <div
                    key={type}
                    className={`dg-activity-stat dg-activity-stat-${type}`}
                >
                    <span>{typeLabel(type)}</span>
                    <strong>{data?.summary[type]??'—'}</strong>
                </div>
            )}
        </div>

        <div className="dg-activity-filters">
            <label>
                <span>{t('Activity Type','မှတ်တမ်းအမျိုးအစား')}</span>
                <select
                    value={draftType}
                    onChange={e=>setDraftType(e.target.value as Filter)}
                >
                    <option value="all">{typeLabel('all')}</option>
                    {TYPES.map(type=>
                        <option key={type} value={type}>
                            {typeLabel(type)}
                        </option>
                    )}
                </select>
            </label>

            <label>
                <span>{t('From Date','စတင်ရက်')}</span>
                <input
                    type="date"
                    value={draftFrom}
                    max={draftTo||undefined}
                    onChange={e=>setDraftFrom(e.target.value)}
                />
            </label>

            <label>
                <span>{t('To Date','ပြီးဆုံးရက်')}</span>
                <input
                    type="date"
                    value={draftTo}
                    min={draftFrom||undefined}
                    onChange={e=>setDraftTo(e.target.value)}
                />
            </label>

            <div className="dg-activity-filter-actions">
                <button
                    type="button"
                    className="dg-activity-button dg-activity-primary"
                    onClick={applyFilters}
                >
                    {t('Apply','စစ်ထုတ်ရန်')}
                </button>

                <button
                    type="button"
                    className="dg-activity-button"
                    onClick={resetFilters}
                >
                    {t('Reset','ပြန်သတ်မှတ်ရန်')}
                </button>
            </div>
        </div>

        {validation&&
            <p className="dg-activity-error" role="alert">
                {validation==='DATE_ORDER'
                    ?t(
                        'From date must not be after To date.',
                        'စတင်ရက်သည် ပြီးဆုံးရက်ထက် မကျော်ရပါ။'
                    )
                    :t('Invalid date.','ရက်စွဲ မမှန်ကန်ပါ။')
                }
            </p>
        }

        <div className="dg-activity-context">
            <span>{typeLabel(query.type)}</span>
            <span>
                {query.from||'—'} — {query.to||'—'}
            </span>
            <span>{t('Myanmar Time (UTC+06:30)','မြန်မာစံတော်ချိန် (UTC+06:30)')}</span>
        </div>

        {loading&&
            <p className="dg-activity-message" role="status">
                {t('Loading activity history…','မှတ်တမ်း ရယူနေပါသည်…')}
            </p>
        }

        {error&&
            <div className="dg-activity-error" role="alert">
                <span>{errorMessage(error)}</span>
                <button
                    type="button"
                    className="dg-activity-button"
                    onClick={refresh}
                >
                    {t('Retry','ထပ်မံကြိုးစားရန်')}
                </button>
            </div>
        }

        {data&&data.items.length===0&&
            <p className="dg-activity-message" role="status">
                {t(
                    'No activity records found.',
                    'ပြင်ဆင်မှု မှတ်တမ်းမတွေ့ရှိပါ။'
                )}
            </p>
        }

        {data&&data.items.map(row=>
            <article
                className="dg-activity-entry"
                key={row.id}
            >
                <header className="dg-activity-entry-header">
                    <div>
                        <strong>
                            {typeLabel(row.type)} {t('Updated','ပြင်ဆင်ထားသည်')}
                        </strong>
                        <div className="dg-activity-entry-meta">
                            <span>{row.actor.username||t('Unknown actor','မသိရှိရသော အသုံးပြုသူ')}</span>
                            <time dateTime={row.created_at}>
                                {dateTime(row.created_at)}
                            </time>
                        </div>
                    </div>
                    <span className={`dg-activity-type dg-activity-type-${row.type}`}>
                        {typeLabel(row.type)}
                    </span>
                </header>

                {row.changes.length===0&&
                    <p className="dg-activity-message">
                        {t(
                            'No displayable field differences.',
                            'ပြသနိုင်သော ပြောင်းလဲမှု မရှိပါ။'
                        )}
                    </p>
                }

                {row.changes.map((change,index)=>
                    <div
                        className="dg-activity-change"
                        key={`${change.entity_id||'charger'}-${change.field}-${index}`}
                    >
                        {change.entity_type&&
                            <div className="dg-activity-entity">
                                <strong>
                                    {change.entity_type==='evse'
                                        ?'EVSE'
                                        :change.entity_type==='connector'
                                            ?'Connector'
                                            :t('Mapping','ချိတ်ဆက်မှု')
                                    }
                                </strong>
                                <span>{operationLabel(change.operation)}</span>
                                <code title={change.entity_id}>
                                    {change.entity_id}
                                </code>
                            </div>
                        }

                        <div className="dg-activity-field">
                            {fieldLabel(change.field)}
                        </div>

                        <div className="dg-activity-difference">
                            <div className="dg-activity-value dg-activity-previous">
                                <span>{t('Previous','ယခင်တန်ဖိုး')}</span>
                                <strong>{display(change.previous,change.field)}</strong>
                            </div>

                            <span
                                className="dg-activity-arrow"
                                aria-hidden="true"
                            >→</span>

                            <div className="dg-activity-value dg-activity-current">
                                <span>{t('Current','လက်ရှိတန်ဖိုး')}</span>
                                <strong>{display(change.current,change.field)}</strong>
                            </div>
                        </div>
                    </div>
                )}
            </article>
        )}

        {data&&
            <footer className="dg-activity-pagination">
                <span>
                    {data.items.length>0
                        ?`${t('Showing','ပြသနေသည်')} ${(query.page-1)*PAGE_SIZE+1}–${(query.page-1)*PAGE_SIZE+data.items.length} / ${data.pagination.total}`
                        :`${t('Records','မှတ်တမ်းများ')}: ${data.pagination.total}`
                    }
                </span>

                <div>
                    <button
                        type="button"
                        className="dg-activity-button"
                        disabled={query.page<=1}
                        onClick={()=>pageTo(query.page-1)}
                    >
                        {t('Previous','ယခင်')}
                    </button>

                    <span>
                        {data.pagination.total_pages===0
                            ?'0 / 0'
                            :`${query.page} / ${data.pagination.total_pages}`
                        }
                    </span>

                    <button
                        type="button"
                        className="dg-activity-button"
                        disabled={query.page>=data.pagination.total_pages}
                        onClick={()=>pageTo(query.page+1)}
                    >
                        {t('Next','နောက်တစ်ခု')}
                    </button>
                </div>
            </footer>
        }
    </section>
}