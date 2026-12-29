import {useEffect,useRef,useState} from 'react'
import {Power,Wrench,AlertTriangle,RefreshCw} from 'lucide-react'
import {Modal} from '../administration/Catalog'
import {useNotification} from '../../components/notifications/NotificationProvider'

export type ManualStatus='enabled'|'disabled'|'maintenance'

type Snapshot={
    id:string
    charger_code:string
    manual_status:ManualStatus
    expected_updated_at:string
    connection_status:string|null
    registration_status:string|null
    has_active_session:boolean
    has_active_reservation:boolean
}

type Props={
    id:string
    code:string
    initialStatus:string
    target:ManualStatus
    token:string
    my:boolean
    allowed:boolean
    close:()=>void
    changed:()=>void
    refresh:()=>void
}

const validStatus=(v:unknown):v is ManualStatus=>
    v==='enabled'||v==='disabled'||v==='maintenance'

const validRevision=(v:unknown):v is string=>
    typeof v==='string'&&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(v)

// DGCHARGE_STATUS_DIALOG_V1
export default function ChargerStatusDialog({
    id,code,initialStatus,target,token,my,
    allowed,close,changed,refresh
}:Props){

    const t=(en:string,mm:string)=>my?mm:en
    const notify=useNotification(my)

    const [snapshot,setSnapshot]=useState<Snapshot|null>(null)
    const [loading,setLoading]=useState(true)
    const [busy,setBusy]=useState(false)
    const [error,setError]=useState('')
    const [blocked,setBlocked]=useState(false)

    const lock=useRef(false)
    const alive=useRef(true)

    const path='/chargers/'+encodeURIComponent(id)+'/status'

    useEffect(()=>{
        alive.current=true
        return ()=>{alive.current=false}
    },[])

    function statusLabel(value:string){
        if(value==='enabled')
            return t('Enabled','ဖွင့်ထားသည်')
        if(value==='disabled')
            return t('Disabled','ပိတ်ထားသည်')
        if(value==='maintenance')
            return t('Maintenance','ပြုပြင်ထိန်းသိမ်းနေသည်')
        return t('Unknown','မသိရသေးပါ')
    }

    const title=target==='enabled'
        ?t('Enable Charger','အားသွင်းစက် ဖွင့်ရန်')
        :target==='disabled'
            ?t('Disable Charger','အားသွင်းစက် ပိတ်ရန်')
            :t('Set Maintenance','ပြုပြင်ထိန်းသိမ်းမှု သတ်မှတ်ရန်')

    function errorLabel(status:string){
        switch(status){
            case '401':
                return t(
                    'Session expired. Please sign in again.',
                    'Session သက်တမ်းကုန်ပါပြီ။ ပြန်လည်ဝင်ရောက်ပါ။'
                )
            case '403':
                return t(
                    'Permission denied.',
                    'လုပ်ဆောင်ခွင့် မရှိပါ။'
                )
            case '404':
                return t(
                    'Charger not found.',
                    'အားသွင်းစက် မတွေ့ရှိပါ။'
                )
            case '409':
                return t(
                    'Status change blocked. Refresh and check the current charger state.',
                    'အခြေအနေ ပြောင်းလဲ၍မရပါ။ Refresh လုပ်ပြီး ပြန်စစ်ဆေးပါ။'
                )
            case '400':
                return t(
                    'Invalid status request.',
                    'တောင်းဆိုမှု မမှန်ကန်ပါ။'
                )
            case '503':
                return t(
                    'Service temporarily unavailable. Refresh before retrying.',
                    'ဝန်ဆောင်မှု ယာယီမရရှိပါ။ ပြန်မလုပ်မီ Refresh လုပ်ပါ။'
                )
            default:
                return t(
                    'Unable to verify the request outcome. Refresh before retrying.',
                    'လုပ်ဆောင်မှုရလဒ်ကို အတည်မပြုနိုင်ပါ။ Refresh လုပ်ပါ။'
                )
        }
    }

    useEffect(()=>{
        const controller=new AbortController()
        let live=true

        setLoading(true)
        setSnapshot(null)
        setError('')
        setBlocked(false)

        async function load(){
            try{
                if(!allowed)throw new Error('403')

                const response=await fetch('/api/v1'+path,{
                    method:'GET',
                    headers:{
                        Authorization:'Bearer '+token,
                        Accept:'application/json'
                    },
                    credentials:'same-origin',
                    cache:'no-store',
                    signal:controller.signal
                })

                if(!response.ok)
                    throw new Error(String(response.status))

                const json=await response.json()
                const data=json.data??json

                if(
                    json.success===false||
                    !data||
                    data.id!==id||
                    data.charger_code!==code||
                    !validStatus(data.manual_status)||
                    !validRevision(data.expected_updated_at)||
                    typeof data.has_active_session!=='boolean'||
                    typeof data.has_active_reservation!=='boolean'
                ){
                    throw new Error('response')
                }

                if(live)setSnapshot(data as Snapshot)

            }catch(e){
                if(live&&!controller.signal.aborted){
                    setError(
                        e instanceof Error?e.message:'request'
                    )
                    setBlocked(true)
                }
            }finally{
                if(live)setLoading(false)
            }
        }

        void load()

        return ()=>{
            live=false
            controller.abort()
        }

    },[id,code,path,token,allowed])

    const stale=!!snapshot&&
        snapshot.manual_status!==initialStatus

    const activeSession=
        snapshot?.has_active_session===true

    const activeReservation=
        snapshot?.has_active_reservation===true

    const duplicate=
        snapshot?.manual_status===target

    const canConfirm=
        allowed&&
        !!snapshot&&
        !loading&&
        !busy&&
        !blocked&&
        !stale&&
        !duplicate&&
        !activeSession&&
        !activeReservation&&
        validStatus(target)

    function cancel(){
        if(lock.current)return

        if(stale||blocked)refresh()

        close()
    }

    async function confirm(){
        if(!canConfirm||!snapshot||lock.current)return

        lock.current=true
        setBusy(true)
        setError('')

        const body={
            manual_status:target,
            expected_updated_at:snapshot.expected_updated_at,
            confirm:true
        }

        try{
            const response=await fetch('/api/v1'+path,{
                method:'PATCH',
                headers:{
                    Authorization:'Bearer '+token,
                    Accept:'application/json',
                    'Content-Type':'application/json'
                },
                credentials:'same-origin',
                cache:'no-store',
                body:JSON.stringify(body)
            })

            if(!response.ok)
                throw new Error(String(response.status))

            const json=await response.json()
            const data=json.data??json

            if(
                json.success===false||
                !data||
                data.id!==id||
                data.manual_status!==target||
                !validRevision(data.expected_updated_at)||
                data.expected_updated_at===snapshot.expected_updated_at
            ){
                throw new Error('response')
            }

            if(alive.current){
                notify.success('PATCH',path,body)
                changed()
            }

        }catch(e){
            if(alive.current){
                setError(
                    e instanceof Error?e.message:'request'
                )
                setBlocked(true)
                notify.error('PATCH')
                refresh()
            }
        }finally{
            lock.current=false

            if(alive.current)setBusy(false)
        }
    }

    return <Modal
        compact
        title={title}
        close={cancel}
    >
        <div
            className="dg-status-dialog"
            aria-busy={loading||busy}
        >
            <div className="dg-status-dialog-heading">
                {target==='maintenance'
                    ?<Wrench size={24}/>
                    :<Power size={24}/>}
                <div>
                    <strong>{code}</strong>
                    <small>{t(
                        'Manual status management',
                        'စီမံမှုအခြေအနေ ပြောင်းလဲခြင်း'
                    )}</small>
                </div>
            </div>

            {loading&&<p role="status">
                <RefreshCw size={16}/>
                {' '}{t(
                    'Checking current charger state...',
                    'လက်ရှိအခြေအနေ စစ်ဆေးနေသည်...'
                )}
            </p>}

            {snapshot&&<>
                <div className="dg-status-transition">
                    <div>
                        <small>{t(
                            'Current Status',
                            'လက်ရှိအခြေအနေ'
                        )}</small>
                        <strong className={snapshot.manual_status}>
                            {statusLabel(snapshot.manual_status)}
                        </strong>
                    </div>
                    <span aria-hidden="true">→</span>
                    <div>
                        <small>{t(
                            'New Status',
                            'ပြောင်းလဲမည့်အခြေအနေ'
                        )}</small>
                        <strong className={target}>
                            {statusLabel(target)}
                        </strong>
                    </div>
                </div>

                <div className="dg-status-connection">
                    <span>OCPP Connection</span>
                    <strong>
                        {snapshot.connection_status==='connected'
                            ?t('Online','ချိတ်ဆက်ထားသည်')
                            :snapshot.connection_status==='disconnected'
                                ?t('Offline','ချိတ်ဆက်မထားပါ')
                                :t('Unknown','မသိရသေးပါ')}
                    </strong>
                </div>

                <div className="dg-status-warning">
                    <AlertTriangle size={18}/>
                    <span>{t(
                        'This changes the manual status only. Physical charger availability is not confirmed.',
                        'စီမံမှုအခြေအနေကိုသာ ပြောင်းလဲမည်။ အားသွင်းစက်၏ လက်တွေ့အခြေအနေကို အတည်မပြုနိုင်သေးပါ။'
                    )}</span>
                </div>

                {target==='enabled'&&
                    <p className="dg-status-note">{t(
                        'Hardware and OCPP identity readiness will be validated by the server.',
                        'Hardware နှင့် OCPP Identity အခြေအနေကို Server မှ စစ်ဆေးမည်။'
                    )}</p>
                }

                {stale&&<p role="alert" className="dg-status-error">
                    {t(
                        'The charger status has changed. Close and refresh.',
                        'စက်အခြေအနေ ပြောင်းလဲထားပါသည်။ ပိတ်ပြီး Refresh လုပ်ပါ။'
                    )}
                </p>}

                {activeSession&&<p role="alert" className="dg-status-error">
                    {t(
                        'Blocked: active charging session.',
                        'အားသွင်းနေဆဲဖြစ်၍ ပြောင်းလဲ၍မရပါ။'
                    )}
                </p>}

                {activeReservation&&<p role="alert" className="dg-status-error">
                    {t(
                        'Blocked: active reservation.',
                        'ကြိုတင်စာရင်းပေးထား၍ ပြောင်းလဲ၍မရပါ။'
                    )}
                </p>}

                {duplicate&&<p role="alert" className="dg-status-error">
                    {t(
                        'Charger is already in the selected status.',
                        'ရွေးချယ်ထားသော အခြေအနေဖြစ်ပြီးသားပါ။'
                    )}
                </p>}
            </>}

            {error&&<p role="alert" className="dg-status-error">
                {errorLabel(error)}
            </p>}

            <footer>
                <button
                    type="button"
                    disabled={busy}
                    onClick={cancel}
                >
                    {blocked||stale
                        ?t('Close','ပိတ်ရန်')
                        :t('Cancel','မလုပ်တော့ပါ')}
                </button>

                <button
                    type="button"
                    className={
                        'dg-status-confirm '+target
                    }
                    disabled={!canConfirm}
                    onClick={()=>void confirm()}
                >
                    {busy
                        ?t('Processing...','လုပ်ဆောင်နေသည်...')
                        :t('Confirm','အတည်ပြုရန်')}
                </button>
            </footer>
        </div>
    </Modal>
}