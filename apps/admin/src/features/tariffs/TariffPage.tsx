import {useState,type ComponentProps} from 'react'
import type TariffMasterPage from './TariffMasterPage'
import TariffAssignmentsPage from './TariffAssignmentsPage'
import './tariff-centralized.css'
type Props=ComponentProps<typeof TariffMasterPage>
type Tab='assignments'|'history'
export default function TariffPage(props:Props){
    const [tab,setTab]=useState<Tab>('assignments')
    const t=(en:string,mm:string)=>props.my?mm:en
    const tabs:{id:Tab;label:string}[]=[
        {id:'assignments',label:t('Assignments','ချိတ်ဆက်မှုများ')},
        {id:'history',label:t('History','မှတ်တမ်း')}
    ]
    return <div className="dg-central-tariffs">
        <nav className="dg-central-tabs"
            aria-label={t('Tariff Management','နှုန်းထားစီမံမှု')}>
            {tabs.map(item=>
                <button
                    key={item.id}
                    type="button"
                    className={tab===item.id?'active':''}
                    aria-pressed={tab===item.id}
                    onClick={()=>setTab(item.id)}
                >
                    {item.label}
                </button>
            )}
        </nav>
        {<TariffAssignmentsPage
                key={tab}
                token={props.token}
                my={props.my}
                permissions={props.permissions}
                historyOnly={tab==='history'}
            />
        }
    </div>
}