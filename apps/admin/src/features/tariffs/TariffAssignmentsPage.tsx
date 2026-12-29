import {useEffect,useState} from 'react'
import GroupedConnectorAssignments from './GroupedConnectorAssignments'

type Props={
    token:string
    my:boolean
    permissions:string[]
    historyOnly?:boolean
}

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

async function inventoryList<T>(
    token:string,
    resource:'stations'|'chargers',
    signal:AbortSignal
):Promise<T[]>{

    const rows:T[]=[]
    const seen=new Set<string>()

    for(let page=1;page<=1000;page++){

        const response=await fetch(
            '/api/v1/'+resource+'?page='+page+'&limit=100',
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

        if(!response.ok)throw Error(resource+' '+response.status)

        const json=await response.json()

        if(json.success!==true)throw Error(resource+' response')

        const data=json.data

        const items=Array.isArray(data)
            ?data
            :Array.isArray(data?.items)
                ?data.items
                :Array.isArray(data?.[resource])
                    ?data[resource]
                    :null

        if(!items)throw Error(resource+' list format')

        for(const item of items){

            if(typeof item.id!=='string'||!item.id)
                throw Error(resource+' id')

            if(seen.has(item.id))
                throw Error(resource+' repeated page')

            seen.add(item.id)
            rows.push(item as T)
        }

        const pagination=data?.pagination??json.pagination

        const totalPages=pagination?.total_pages??
            pagination?.totalPages

        const total=pagination?.total??data?.total??json.total

        if(Number.isSafeInteger(totalPages)){
            if(page>=totalPages)return rows
        }else if(Number.isSafeInteger(total)){
            if(rows.length>=total)return rows
        }else if(items.length<100){
            return rows
        }

        if(!items.length)throw Error(resource+' incomplete list')
    }

    throw Error(resource+' page limit exceeded')
}


export default function TariffAssignmentsPage({
    token,my,permissions,historyOnly=false
}:Props){

    const allowed=permissions.includes('tariff.view')

    const [stations,setStations]=useState<Station[]>([])
    const [chargers,setChargers]=useState<Charger[]>([])
    const [loading,setLoading]=useState(true)
    const [error,setError]=useState('')
    const [refresh,setRefresh]=useState(0)

    useEffect(()=>{

        if(!allowed)return

        const controller=new AbortController()
        const signal=controller.signal

        setLoading(true)
        setError('')
        setStations([])
        setChargers([])

        Promise.all([
            inventoryList<Station>(
                token,'stations',signal
            ),
            inventoryList<Charger>(
                token,'chargers',signal
            )
        ]).then(([s,c])=>{

            if(signal.aborted)return

            if(s.some(x=>
                typeof x.station_code!=='string'||
                typeof x.station_name!=='string'
            ))throw Error('Station list fields')

            if(c.some(x=>
                typeof x.charger_code!=='string'||
                typeof x.station_id!=='string'
            ))throw Error('Charger list fields')

            setStations(s)
            setChargers(c)

        }).catch(e=>{

            if(!signal.aborted)
                setError(e instanceof Error
                    ?e.message
                    :'Inventory load failed')

        }).finally(()=>{

            if(!signal.aborted)setLoading(false)
        })

        return()=>controller.abort()

    },[token,refresh,allowed])

    if(!allowed)return null

    return <GroupedConnectorAssignments
        token={token}
        my={my}
        permissions={permissions}
        stations={stations}
        chargers={chargers}
        loading={loading}
        error={error}
        refresh={()=>setRefresh(x=>x+1)}
        historyOnly={historyOnly}
    />
}