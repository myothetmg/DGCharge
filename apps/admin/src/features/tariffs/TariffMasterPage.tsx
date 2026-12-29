import {useEffect,useRef,useState} from 'react'
import {
    Wallet,CheckCircle,Power,Plus,
    RefreshCw,Eye,Pencil,Trash2
} from 'lucide-react'

import {useNotification} from '../../components/notifications/NotificationProvider'
import TariffForm from './TariffForm'
import TariffDetailsModal from './TariffDetailsModal'
import TariffActionDialog,{type TariffAction} from './TariffActionDialog'
import {
    tariffApi,rateLabel,errorLabel,validRevision,
    type Tariff,type TariffList,type TariffInput
} from './tariff-api'

import './tariff-management.css'

type Props={
    token:string
    my:boolean
    roles:string[]
    permissions:string[]
}

type Mode='add'|'view'|'edit'|TariffAction

const LIMIT=10

export default function TariffPage({
    token,my,roles,permissions
}:Props){
    const t=(en:string,mm:string)=>my?mm:en
    const notify=useNotification(my)

    const allowed=(p:string)=>
        roles.includes('root_admin')&&
        permissions.includes('tariff.view')&&
        permissions.includes(p)

    const canView=allowed('tariff.view')
    const canCreate=allowed('tariff.create')
    const canEdit=allowed('tariff.update')
    const canDelete=allowed('tariff.delete')

    const [rows,setRows]=useState<Tariff[]>([])
    const [total,setTotal]=useState(0)
    const [summary,setSummary]=useState<TariffList['summary']>()
    const [search,setSearch]=useState('')
    const [query,setQuery]=useState('')
    const [status,setStatus]=useState('')
    const [page,setPage]=useState(1)
    const [refresh,setRefresh]=useState(0)
    const [loading,setLoading]=useState(true)
    const [listError,setListError]=useState('')
    const [mode,setMode]=useState<Mode|null>(null)
    const [selected,setSelected]=useState<Tariff>()
    const [busy,setBusy]=useState(false)
    const [mutationError,setMutationError]=useState('')
    const lock=useRef(false)

    useEffect(()=>{
        const timer=window.setTimeout(()=>{
            setPage(1)
            setQuery(search.trim())
        },300)
        return ()=>clearTimeout(timer)
    },[search])

    useEffect(()=>{
        if(!canView)return

        const controller=new AbortController()
        let live=true

        setLoading(true)
        setListError('')

        const params=new URLSearchParams({
            page:String(page),
            limit:String(LIMIT)
        })

        if(query)params.set('search',query)
        if(status)params.set('status',status)

        tariffApi<TariffList>(
            token,
            '?'+params.toString(),
            'GET',
            undefined,
            controller.signal
        ).then(data=>{
            if(!live)return

            if(
                !Array.isArray(data.items)||
                !Number.isFinite(Number(data.pagination?.total))
            )throw Error('Invalid list')

            setRows(data.items)
            setTotal(Number(data.pagination?.total))
            // Summary loaded independently.

            const max=Math.max(1,Math.ceil(Number(data.pagination?.total)/LIMIT))
            if(page>max)setPage(max)
        }).catch(e=>{
            if(live){
                setRows([])
                setTotal(0)
                setListError(errorLabel(e,my))
            }
        }).finally(()=>{
            if(live)setLoading(false)
        })

        return ()=>{
            live=false
            controller.abort()
        }
    },[token,page,query,status,refresh,canView,my])

    useEffect(()=>{
        if(!canView)return

        const controller=new AbortController()
        let live=true

        setSummary(undefined)

        async function count(status:string){
            const data=await tariffApi<TariffList>(
                token,
                '?page=1&limit=1&status='+status,
                'GET',
                undefined,
                controller.signal
            )

            const total=Number(data.pagination?.total)

            if(!Number.isSafeInteger(total)||total<0){
                throw Error('Invalid summary')
            }

            return total
        }

        Promise.all([
            count('active'),
            count('inactive')
        ]).then(([active,inactive])=>{
            if(live){
                setSummary({
                    total:active+inactive,
                    active,
                    inactive
                })
            }
        }).catch(()=>{
            if(live)setSummary(undefined)
        })

        return ()=>{
            live=false
            controller.abort()
        }
    },[token,refresh,canView])

    function close(){
        if(lock.current)return
        setMode(null)
        setSelected(undefined)
        setMutationError('')
        setRefresh(v=>v+1)
    }

    async function open(row:Tariff,next:Mode){
        if(lock.current||mode)return

        if(next==='view'&&!canView)return
        if(next==='delete'&&!canDelete)return
        if(['edit','activate','deactivate'].includes(next)&&!canEdit)return

        lock.current=true
        setBusy(true)
        setMutationError('')

        try{
            const data=await tariffApi<Tariff>(
                token,'/'+row.id
            )

            if(
                data.id!==row.id||
                !validRevision(data.revision)
            )throw Error('Invalid revision')

            setSelected(data)
            setMode(next)
        }catch(e){
            notify.show(
                'error',
                errorLabel(e,false),
                errorLabel(e,true)
            )
        }finally{
            lock.current=false
            setBusy(false)
        }
    }

    async function mutate(input?:TariffInput){
        if(lock.current||!mode||mutationError)return

        if(mode==='add'&&!canCreate)return
        if(mode==='delete'&&!canDelete)return
        if(['edit','activate','deactivate'].includes(mode)&&!canEdit)return

        if(
            mode!=='add'&&
            (!selected||!validRevision(selected.revision))
        )return

        lock.current=true
        setBusy(true)
        setMutationError('')

        let method='POST'
        let path=''
        let body:object={}

        try{
            switch(mode){
                case 'add':
                    body={...input,confirm:true}
                    break

                case 'edit':
                    method='PATCH'
                    path='/'+selected!.id
                    body={
                        tariff_name:input!.tariff_name,
                        description:input!.description,
                        expected_revision:selected!.revision,
                        confirm:true
                    }
                    break

                case 'activate':
                case 'deactivate':
                    method='PATCH'
                    path='/'+selected!.id+'/status'
                    body={
                        status:mode==='activate'?'active':'inactive',
                        expected_revision:selected!.revision,
                        confirm:true
                    }
                    break

                case 'delete':
                    method='DELETE'
                    path='/'+selected!.id
                    body={
                        expected_revision:selected!.revision,
                        confirm:true
                    }
                    break

                default:
                    return
            }

            await tariffApi<unknown>(
                token,path,method,body
            )

            notify.success(method,'/tariffs'+path,body)

            setMode(null)
            setSelected(undefined)

            if(mode==='add'){
                setPage(1)
                setSearch('')
                setQuery('')
                setStatus('')
            }

            setRefresh(v=>v+1)
        }catch(e){
            setMutationError(errorLabel(e,my))
            notify.show(
                'error',
                errorLabel(e,false),
                errorLabel(e,true)
            )
        }finally{
            lock.current=false
            setBusy(false)
        }
    }

    const stats=[
        [t('Total Tariffs','နှုန်းထားစုစုပေါင်း'),summary?.total,Wallet],
        [t('Active','အသုံးပြုနေသည်'),summary?.active,CheckCircle],
        [t('Inactive','ပိတ်ထားသည်'),summary?.inactive,Power]
    ] as const

    if(!canView)return <p role="alert">
        {t('Access denied.','ကြည့်ရှုခွင့်မရှိပါ။')}
    </p>

    return <section className="iam-catalog dg-tariff-page">
        <div className="iam-stats">
            {stats.map(([label,value,Icon])=>
                <article key={label}>
                    <span className="iam-stat-icon"><Icon/></span>
                    <div>
                        <span>{label}</span>
                        <b>{loading||listError?'—':value??'—'}</b>
                    </div>
                </article>
            )}
        </div>

        <header>
            <input
                type="search"
                maxLength={150}
                aria-label={t('Search tariffs','နှုန်းထား ရှာရန်')}
                placeholder={t('Search tariffs...','နှုန်းထား ရှာရန်...')}
                value={search}
                onChange={e=>setSearch(e.target.value)}
            />

            <select
                aria-label={t('Status','အခြေအနေ')}
                value={status}
                onChange={e=>{
                    setStatus(e.target.value)
                    setPage(1)
                }}
            >
                <option value="">{t('All Statuses','အခြေအနေအားလုံး')}</option>
                <option value="active">{t('Active','အသုံးပြုနေသည်')}</option>
                <option value="inactive">{t('Inactive','ပိတ်ထားသည်')}</option>
            </select>

            <button onClick={()=>{
                setSearch('')
                setQuery('')
                setStatus('')
                setPage(1)
            }}>{t('Reset','ပြန်သတ်မှတ်ရန်')}</button>

            <button disabled={loading||busy} onClick={()=>setRefresh(v=>v+1)}>
                <RefreshCw size={16}/>
                {t('Refresh','ပြန်လည်ရယူရန်')}
            </button>

            {canCreate&&<button
                className="iam-primary"
                disabled={busy||!!mode}
                onClick={()=>{
                    setMutationError('')
                    setSelected(undefined)
                    setMode('add')
                }}
            >
                <Plus size={16}/>
                {t('Add Tariff','နှုန်းထား ထည့်ရန်')}
            </button>}
        </header>

        {listError&&<p role="alert">{listError}</p>}
        {loading&&<p role="status">{t('Loading...','ရယူနေသည်...')}</p>}

        {!loading&&!listError&&
            <div className="iam-table-wrap">
                <table>
                    <thead><tr>
                        <th>No.</th>
                        <th>{t('Tariff Code','နှုန်းထားကုဒ်')}</th>
                        <th>{t('Tariff Name','နှုန်းထားအမည်')}</th>
                        <th>{t('Rate','နှုန်းထား')} (MMK/kWh)</th>
                        <th>{t('Status','အခြေအနေ')}</th>
                        <th>{t('Actions','လုပ်ဆောင်ချက်များ')}</th>
                    </tr></thead>

                    <tbody>
                        {rows.map((row,index)=>
                            <tr key={row.id}>
                                <td>{(page-1)*LIMIT+index+1}</td>
                                <td>{row.tariff_code}</td>
                                <td>{row.tariff_name}</td>
                                <td className="dg-tariff-rate">{rateLabel(row.price_per_kwh)}</td>
                                <td>
                                    <span className={'user-state '+row.status}>
                                        {row.status==='active'
                                            ?t('Active','အသုံးပြုနေသည်')
                                            :t('Inactive','ပိတ်ထားသည်')}
                                    </span>
                                </td>
                                <td>
                                    <div className="iam-actions">
                                        <button
                                            title={t('View','ကြည့်ရန်')}
                                            aria-label={t('View','ကြည့်ရန်')+' '+row.tariff_code}
                                            disabled={busy||!!mode}
                                            onClick={()=>open(row,'view')}
                                        ><Eye size={16}/></button>

                                        {canEdit&&<button
                                            title={t('Edit','ပြင်ရန်')}
                                            aria-label={t('Edit','ပြင်ရန်')+' '+row.tariff_code}
                                            disabled={busy||!!mode}
                                            onClick={()=>open(row,'edit')}
                                        ><Pencil size={16}/></button>}

                                        {canEdit&&<button
                                            title={row.status==='active'?t('Deactivate','ပိတ်ရန်'):t('Activate','ဖွင့်ရန်')}
                                            aria-label={row.status==='active'?t('Deactivate','ပိတ်ရန်'):t('Activate','ဖွင့်ရန်')}
                                            disabled={busy||!!mode}
                                            onClick={()=>open(row,row.status==='active'?'deactivate':'activate')}
                                        ><Power size={16}/></button>}

                                        {canDelete&&<button
                                            className="dg-tariff-delete"
                                            title={t('Delete','ဖျက်ရန်')}
                                            aria-label={t('Delete','ဖျက်ရန်')+' '+row.tariff_code}
                                            disabled={busy||!!mode}
                                            onClick={()=>open(row,'delete')}
                                        ><Trash2 size={16}/></button>}
                                    </div>
                                </td>
                            </tr>
                        )}

                        {!rows.length&&<tr>
                            <td colSpan={6}>
                                {t('No tariffs found.','နှုန်းထား မတွေ့ပါ။')}
                            </td>
                        </tr>}
                    </tbody>
                </table>
            </div>
        }

        <footer className="iam-pagination">
            <span>
                {t('Total','စုစုပေါင်း')}: {listError?'—':total}
            </span>
            <button
                disabled={loading||page<=1}
                aria-label={t('Previous page','ယခင်စာမျက်နှာ')}
                onClick={()=>setPage(v=>v-1)}
            >←</button>

            {page} / {Math.max(1,Math.ceil(total/LIMIT))}

            <button
                disabled={loading||page*LIMIT>=total}
                aria-label={t('Next page','နောက်စာမျက်နှာ')}
                onClick={()=>setPage(v=>v+1)}
            >→</button>
        </footer>

        {mode==='add'&&canCreate&&
            <TariffForm
                my={my}
                busy={busy}
                error={mutationError}
                close={close}
                save={mutate}
            />
        }

        {mode==='edit'&&selected&&canEdit&&
            <TariffForm
                key={selected.id}
                row={selected}
                my={my}
                busy={busy}
                error={mutationError}
                close={close}
                save={mutate}
            />
        }

        {mode==='view'&&selected&&
            <TariffDetailsModal
                row={selected}
                my={my}
                close={close}
            />
        }

        {selected&&
            (mode==='activate'||mode==='deactivate'||mode==='delete')&&
            <TariffActionDialog
                row={selected}
                action={mode}
                my={my}
                busy={busy}
                error={mutationError}
                close={close}
                confirm={()=>mutate()}
            />
        }
    </section>
}