import {Modal} from '../administration/Catalog'
import {type Tariff,rateLabel} from './tariff-api'

export type TariffAction='activate'|'deactivate'|'delete'

export default function TariffActionDialog({
    row,action,my,busy,error,close,confirm
}:{
    row:Tariff
    action:TariffAction
    my:boolean
    busy:boolean
    error:string
    close:()=>void
    confirm:()=>void
}){
    const t=(en:string,mm:string)=>my?mm:en

    const title=action==='delete'
        ?t('Delete Tariff','နှုန်းထား ဖျက်ရန်')
        :action==='activate'
            ?t('Activate Tariff','နှုန်းထား ဖွင့်ရန်')
            :t('Deactivate Tariff','နှုန်းထား ပိတ်ရန်')

    return <Modal compact title={title} close={()=>{if(!busy)close()}}>
        <div className="dg-tariff-confirm">
            <strong>{row.tariff_code}</strong>
            <p>{row.tariff_name}</p>
            <p>{rateLabel(row.price_per_kwh)} MMK/kWh</p>

            <p>{action==='delete'
                ?t(
                    'Deletion is permanent. Tariffs with assignment history cannot be deleted.',
                    'အပြီးတိုင်ဖျက်ပါမည်။ ချိတ်ဆက်မှုမှတ်တမ်းရှိသော နှုန်းထားကို ဖျက်၍မရပါ။'
                )
                :action==='deactivate'
                    ?t(
                        'Current or future assignments must be removed before deactivation.',
                        'လက်ရှိနှင့် အနာဂတ်ချိတ်ဆက်မှုများ ရုပ်သိမ်းပြီးမှ ပိတ်နိုင်ပါမည်။'
                    )
                    :t(
                        'Activate this tariff for future assignments?',
                        'ဤနှုန်းထားကို အသုံးပြုနိုင်ရန် ဖွင့်မည်လား။'
                    )
            }</p>

            {error&&<p role="alert">{error}</p>}

            <footer>
                <button disabled={busy} onClick={close}>
                    {t('Cancel','မလုပ်တော့ပါ')}
                </button>
                <button
                    className={action==='delete'?'dg-tariff-danger':''}
                    disabled={busy||!!error}
                    onClick={confirm}
                >
                    {busy?t('Processing...','လုပ်ဆောင်နေသည်...'):t('Confirm','အတည်ပြုရန်')}
                </button>
            </footer>
        </div>
    </Modal>
}