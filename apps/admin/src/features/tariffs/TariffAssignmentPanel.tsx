import {useEffect,useRef,useState} from 'react'
import {useNotification} from '../../components/notifications/NotificationProvider'
import {
    tariffApi,
    rateLabel,
    validRevision,
    errorLabel,
    type Tariff
} from './tariff-api'
import './tariff-assignment.css'
type Scope='station'|'charger'|'connector'
type Assignment={
    id:string
    tariff_id:string
    tariff_code?:string
    tariff_name?:string
    price_per_kwh?:string|number
    effective_from:string
    effective_to:string|null
    assignment_status?:string
}
type AssignmentState={
    scope:Scope
    resource_id:string
    current_assignment:Assignment|null
    future_assignment_exists:boolean
    assignment_count:number
    revision:string
}
type History={
    items:Assignment[]
    pagination:{
        page:number
        limit:number
        total:number
        total_pages:number
    }
}
type Effective={
    connector_id:string
    available:boolean
    tariff:{
        tariff_code:string
        tariff_name:string
        price_per_kwh:string|number
        source_type:Scope
    }|null
}
type Props={
    onChanged?:()=>void
    onBusyChange?:(busy:boolean)=>void
    readOnly?:boolean
    historyOnly?:boolean
    scope:Scope
    id:string
    label?:string
    token:string
    my:boolean
    permissions:string[]
}
const LIMIT=5
export default function TariffAssignmentPanel({
    scope,id,label,token,my,permissions,readOnly=false,historyOnly=false,onChanged,onBusyChange
}:Props){
    const t=(en:string,mm:string)=>my?mm:en
    const notify=useNotification(my)
    const allowed=permissions.includes('tariff.view')
    const editable=scope==='connector'&&!readOnly&&!historyOnly&&permissions.includes('tariff.update')
    const path='/assignments/'+scope+'/'+encodeURIComponent(id)
    const [state,setState]=useState<AssignmentState>()
    const [history,setHistory]=useState<History>()
    const [effective,setEffective]=useState<Effective>()
    const [options,setOptions]=useState<Tariff[]>([])
    const [selected,setSelected]=useState('')
    const [page,setPage]=useState(1)
    const [refresh,setRefresh]=useState(0)
    const [loading,setLoading]=useState(true)
    const [busy,setBusy]=useState(false)
    const [error,setError]=useState('')
    const [historyError,setHistoryError]=useState(false)
    const [confirm,setConfirm]=useState<'assign'|'replace'|'unassign'|null>(null)
    const lock=useRef(false)
    useEffect(()=>{
        if(!allowed||historyOnly)return
        const controller=new AbortController()
        const signal=controller.signal
        setLoading(true)
        setError('')
        setState(undefined)
        setEffective(undefined)
        setOptions([])
        setSelected('')
        setConfirm(null)
        async function load(){
            try{
                const result=await tariffApi<AssignmentState>(
                    token,path,'GET',undefined,signal
                )
                if(
                    result.resource_id!==id||
                    result.scope!==scope||
                    !validRevision(result.revision)||
                    typeof result.future_assignment_exists!=='boolean'
                )throw Error('response')
                const all:Tariff[]=result.current_assignment
                    ?[await tariffApi<Tariff>(token,'/'+encodeURIComponent(result.current_assignment.tariff_id),'GET',undefined,signal)]
                    :[]
                let resolved:Effective|undefined
                if(scope==='connector'){
                    resolved=await tariffApi<Effective>(
                        token,
                        '/effective/'+encodeURIComponent(id),
                        'GET',undefined,signal
                    )
                    if(resolved.connector_id!==id||
                        typeof resolved.available!=='boolean'||
                        resolved.available!==Boolean(resolved.tariff)
                    )throw Error('response')
                }
                if(!signal.aborted){
                    setState(result)
                    setOptions(all)
                    setEffective(resolved)
                }
            }catch(e){
                if(!signal.aborted)setError(errorLabel(e,my))
            }finally{
                if(!signal.aborted)setLoading(false)
            }
        }
        void load()
        return()=>controller.abort()
    },[token,path,id,scope,refresh,allowed,editable,my,historyOnly])
    useEffect(()=>{
        if(!allowed)return
        const controller=new AbortController()
        setHistory(undefined)
        setHistoryError(false)
        tariffApi<History>(
            token,
            path+'/history?page='+page+'&limit='+LIMIT,
            'GET',undefined,controller.signal
        ).then(data=>{
            if(!Array.isArray(data.items)||
                !Number.isSafeInteger(data.pagination?.total)
            )throw Error('response')
            if(!controller.signal.aborted)setHistory(data)
        }).catch(()=>{
            if(!controller.signal.aborted)setHistoryError(true)
        })
        return()=>controller.abort()
    },[token,path,page,refresh,allowed])
    const current=state?.current_assignment
    const currentTariff=options.find(
        x=>x.id===current?.tariff_id
    )
    const chosen=/^[0-9]+$/.test(selected)&&Number.isSafeInteger(Number(selected))&&Number(selected)>=1&&Number(selected)<=9999999999
    const canChange=Boolean(
        allowed&&editable&&state&&
        !state.future_assignment_exists&&
        !loading&&!busy&&!error
    )
    function reload(){
        setPage(1)
        setRefresh(x=>x+1)
    }
    async function mutate(){
        if(!canChange||!state||!confirm||lock.current)return
        const operation=confirm
        if(operation==='assign'&&current)return
        if(operation!=='assign'&&!current)return
        if(operation!=='unassign'&&
            !chosen
        )return
        lock.current=true
        onBusyChange?.(true)
        setBusy(true)
        try{
            if(operation==='unassign'){
                const result=await tariffApi<AssignmentState>(token,path,'DELETE',{
                    expected_revision:state.revision,confirm:true
                })
                if(result.resource_id!==id||result.scope!==scope||!validRevision(result.revision))throw Error('response')
            }else{
                const result=await tariffApi<{changed:number;skipped:number}>(token,'/direct-rate','POST',{
                    scope:'connector',price_per_kwh:Number(selected),items:[{resource_id:id,expected_revision:state.revision}],confirm:true
                })
                if(!Number.isSafeInteger(result.changed)||!Number.isSafeInteger(result.skipped)||result.changed<0||result.skipped<0||result.changed+result.skipped!==1)throw Error('response')
            }
            notify.show(
                'success',
                'Tariff assignment updated.',
                'နှုန်းထားချိတ်ဆက်မှု ပြင်ဆင်ပြီးပါပြီ။'
            )
            setConfirm(null)
            setState(undefined)
            setLoading(true)
            reload()
            onChanged?.()
        }catch(e){
            const message=errorLabel(e,my)
            setError(message)
            setConfirm(null)
            notify.show('error',message,message)
        }finally{
            lock.current=false
            onBusyChange?.(false)
            setBusy(false)
        }
    }
    function date(value:string|null|undefined){
        if(!value)return '—'
        const d=new Date(value)
        return Number.isNaN(d.getTime())
            ?'—'
            :d.toLocaleString('en-GB',{
                timeZone:'Asia/Yangon',
                dateStyle:'medium',
                timeStyle:'short'
            })
    }
    const heading=label??(scope==='connector'?t('Connector Rate','ချိတ်ဆက်ပေါက်နှုန်းထား'):scope==='station'?t('Station Tariff History','စခန်းနှုန်းထားမှတ်တမ်း'):t('Charger Tariff History','စက်နှုန်းထားမှတ်တမ်း'))
    if(!allowed)return null
    return <section className="dg-tariff-assignment">
        <header className="dg-ta-header">
            <h3>{heading}</h3>
            <button type="button"
                disabled={busy||(loading&&!historyOnly)}
                onClick={reload}>
                {t('Refresh','ပြန်လည်ရယူရန်')}
            </button>
        </header>
        {loading&&!historyOnly&&<p role="status">
            {t('Loading tariff assignment...','နှုန်းထား ရယူနေသည်...')}
        </p>}
        {error&&<p role="alert" className="dg-ta-warning">
            {error}
        </p>}
        {state&&!historyOnly&&<>
            <div className="dg-ta-current">
                <span>{t('Direct Assignment','တိုက်ရိုက်ချိတ်ဆက်မှု')}</span>
                {current?<>
                    <strong>
                        {t('Assigned','သတ်မှတ်ထားသည်')}
                    </strong>

                    {(current.price_per_kwh??
                      currentTariff?.price_per_kwh)!==undefined&&
                        <b>
                            {rateLabel(
                                current.price_per_kwh??
                                currentTariff!.price_per_kwh
                            )} MMK / kWh
                        </b>
                    }
                    <small>
                        {t('Effective from','စတင်သက်ရောက်ချိန်')}: {date(current.effective_from)}
                    </small>
                </>:<strong>
                    {t('Not assigned','ချိတ်ဆက်မထားပါ')}
                </strong>}
            </div>
            {scope==='connector'&&effective&&
                <div className="dg-ta-effective">
                    <span>{t('Effective Tariff','သက်ရောက်နေသောနှုန်းထား')}</span>
                    {effective.available&&effective.tariff?<>
                        <strong>
                            {rateLabel(effective.tariff.price_per_kwh)}
                            {' MMK / kWh'}
                        </strong>

                        <small>
                            {t('Source','ရင်းမြစ်')}:
                            {' '}
                            {effective.tariff.source_type==='connector'?t('Connector','ချိတ်ဆက်ပေါက်'):t('Invalid rate source','နှုန်းထားရင်းမြစ် မမှန်ပါ')}
                        </small>
                    </>:<strong>
                        {t('No effective tariff','သက်ရောက်သောနှုန်းထား မရှိပါ')}
                    </strong>}
                </div>
            }
            {state.future_assignment_exists&&
                <p className="dg-ta-warning">
                    {t(
                        'A future assignment exists. Changes are blocked.',
                        'အနာဂတ်နှုန်းထား သတ်မှတ်ထားသဖြင့် ပြင်ဆင်၍မရပါ။'
                    )}
                </p>
            }
            {editable&&<div className="dg-ta-controls">
                <label>
                    {t('Rate (MMK/kWh)','နှုန်းထား (MMK/kWh)')}
                    <input type="number" min={1} max={9999999999} step={1}
                        value={selected} disabled={!canChange||Boolean(confirm)}
                        onChange={e=>setSelected(e.target.value)}/>
                </label>
                <div className="dg-ta-buttons">
                    <button type="button"
                        className="iam-primary"
                        disabled={!canChange||!chosen||Boolean(confirm)}
                        onClick={()=>setConfirm(current?'replace':'assign')}>
                        {current
                            ?t('Change Rate','နှုန်းထားအစားထိုးရန်')
                            :t('Set Rate','နှုန်းထားချိတ်ဆက်ရန်')}
                    </button>
                    {current&&<button type="button"
                        disabled={!canChange||Boolean(confirm)}
                        onClick={()=>setConfirm('unassign')}>
                        {t('Remove Direct Rate','တိုက်ရိုက်နှုန်းထားဖြုတ်ရန်')}
                    </button>}
                </div>
            </div>}
            {confirm&&<div className="dg-ta-confirm">
                <strong>
                    {confirm==='unassign'
                        ?t('Confirm unassignment','ချိတ်ဆက်မှုဖြုတ်ရန် အတည်ပြုပါ')
                        :confirm==='replace'
                        ?t('Confirm replacement','အစားထိုးရန် အတည်ပြုပါ')
                        :t('Confirm assignment','ချိတ်ဆက်ရန် အတည်ပြုပါ')}
                </strong>
                <p>{heading}</p>
                {current&&<p>
                    {t('Current','လက်ရှိ')}:
                    {' '}{current.price_per_kwh!==undefined?rateLabel(current.price_per_kwh):currentTariff?rateLabel(currentTariff.price_per_kwh):'—'} MMK/kWh
                </p>}
                {confirm!=='unassign'&&chosen&&<p>
                    {t('New tariff','နှုန်းထားအသစ်')}:
                    {' '}{rateLabel(Number(selected))} MMK/kWh
                </p>}
                <p>
                    {t(
                        'Changes take effect immediately. Existing assignment history is retained.',
                        'ပြောင်းလဲမှု ချက်ချင်းသက်ရောက်မည်။ ယခင်မှတ်တမ်းများ ဆက်လက်သိမ်းဆည်းထားမည်။'
                    )}
                </p>
                <div className="dg-ta-buttons">
                    <button type="button" disabled={busy}
                        onClick={()=>setConfirm(null)}>
                        {t('Cancel','ပယ်ဖျက်ရန်')}
                    </button>
                    <button type="button" className="iam-primary"
                        disabled={!canChange}
                        onClick={()=>void mutate()}>
                        {busy?t('Saving...','သိမ်းဆည်းနေသည်...'):t('Confirm','အတည်ပြုရန်')}
                    </button>
                </div>
            </div>}
        </>}
        <h4>{t('Assignment History','နှုန်းထားမှတ်တမ်း')}</h4>
        {historyError?<p role="alert">
            {t('Unable to load history.','မှတ်တမ်းရယူ၍မရပါ။')}
        </p>:!history?<p role="status">
            {t('Loading history...','မှတ်တမ်းရယူနေသည်...')}
        </p>:<>
            <div className="iam-table-wrap">
                <table>
                    <thead>
                        <tr>
                            
                            <th>MMK/kWh</th>
                            <th>{t('From','စတင်ချိန်')}</th>
                            <th>{t('To','ပြီးဆုံးချိန်')}</th>
                            <th>{t('Status','အခြေအနေ')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {history.items.map(x=><tr key={x.id}>
                            
                            <td>{x.price_per_kwh===undefined?'—':rateLabel(x.price_per_kwh)}</td>
                            <td>{date(x.effective_from)}</td>
                            <td>{date(x.effective_to)}</td>
                            <td>{x.assignment_status==='current'
                                ?t('Current','လက်ရှိ')
                                :x.assignment_status==='expired'
                                ?t('Expired','ပြီးဆုံး')
                                :x.assignment_status==='scheduled'
                                ?t('Scheduled','ကြိုတင်သတ်မှတ်')
                                :x.assignment_status??'—'}</td>
                        </tr>)}
                    </tbody>
                </table>
            </div>
            {!history.items.length&&<p>
                {t('No assignment history.','နှုန်းထားမှတ်တမ်း မရှိပါ။')}
            </p>}
            <div className="dg-ta-pagination">
                <span>
                    {t('Total','စုစုပေါင်း')}: {history.pagination.total}
                </span>
                <button type="button" disabled={page<=1||busy}
                    onClick={()=>setPage(p=>p-1)}>←</button>
                <span>{page} / {Math.max(1,history.pagination.total_pages)}</span>
                <button type="button"
                    disabled={page>=history.pagination.total_pages||busy}
                    onClick={()=>setPage(p=>p+1)}>→</button>
            </div>
        </>}
    </section>
}