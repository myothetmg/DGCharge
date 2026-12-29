import {Modal} from '../administration/Catalog'
import {type Tariff,rateLabel} from './tariff-api'

export default function TariffDetailsModal({
    row,my,close
}:{
    row:Tariff
    my:boolean
    close:()=>void
}){
    const t=(en:string,mm:string)=>my?mm:en

    function date(value?:string){
        if(!value)return '—'
        const d=new Date(value)
        return Number.isNaN(d.getTime())
            ?'—'
            :d.toLocaleString(my?'my-MM':'en-GB',{
                timeZone:'Asia/Yangon'
            })
    }

    const fields=[
        [t('Tariff Code','နှုန်းထားကုဒ်'),row.tariff_code],
        [t('Tariff Name','နှုန်းထားအမည်'),row.tariff_name],
        [t('Charging Rate','အားသွင်းနှုန်းထား'),rateLabel(row.price_per_kwh)+' MMK/kWh'],
        [t('Currency','ငွေကြေး'),row.currency_code],
        [t('Status','အခြေအနေ'),row.status==='active'?t('Active','အသုံးပြုနေသည်'):t('Inactive','ပိတ်ထားသည်')],
        [t('Created At','ဖန်တီးချိန်'),date(row.created_at)],
        [t('Updated At','ပြင်ဆင်ချိန်'),date(row.updated_at)]
    ]

    return <Modal
        title={t('Tariff Details','နှုန်းထား အသေးစိတ်')}
        close={close}
    >
        <div className="dg-tariff-detail">
            <div className="dg-tariff-banner">
                <small>{row.tariff_code}</small>
                <h2>{row.tariff_name}</h2>
                <strong>{rateLabel(row.price_per_kwh)} MMK/kWh</strong>
            </div>

            <div className="iam-profile-grid">
                {fields.map(([label,value])=>
                    <div key={label}>
                        <span>{label}</span>
                        <strong>{value||'—'}</strong>
                    </div>
                )}
            </div>

            <section className="dg-tariff-description">
                <h3>{t('Description','ဖော်ပြချက်')}</h3>
                <p>{row.description||'—'}</p>
            </section>

            <p className="dg-tariff-note">
                {t(
                    'Assignment history is managed separately.',
                    'နှုန်းထား ချိတ်ဆက်မှုမှတ်တမ်းများကို သီးခြားစီမံပါမည်။'
                )}
            </p>

            <footer>
                <button onClick={close}>
                    {t('Close','ပိတ်ရန်')}
                </button>
            </footer>
        </div>
    </Modal>
}