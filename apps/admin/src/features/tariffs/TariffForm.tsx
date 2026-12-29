import {useState,type FormEvent} from 'react'
import {Modal} from '../administration/Catalog'
import {type Tariff,type TariffInput,rateLabel} from './tariff-api'

type Props={
    my:boolean
    row?:Tariff
    busy:boolean
    error:string
    close:()=>void
    save:(input:TariffInput)=>void
}

export default function TariffForm({
    my,row,busy,error,close,save
}:Props){
    const t=(en:string,mm:string)=>my?mm:en

    const [code,setCode]=useState(row?.tariff_code??'')
    const [name,setName]=useState(row?.tariff_name??'')
    const [price,setPrice]=useState('')
    const [description,setDescription]=useState(row?.description??'')
    const [pending,setPending]=useState<TariffInput|null>(null)
    const [validation,setValidation]=useState('')

    function submit(e:FormEvent){
        e.preventDefault()

        if(busy)return

        setValidation('')

        const input:TariffInput={
            tariff_name:name.trim(),
            description:description.trim()||null
        }

        if(!input.tariff_name){
            setValidation(t('Name is required.','အမည်ထည့်ရန် လိုအပ်ပါသည်။'))
            return
        }

        if(!row){
            const amount=Number(price)
            const normalized=code.trim().toUpperCase()

            if(
                !/^[A-Z0-9][A-Z0-9._-]{0,49}$/.test(normalized)||
                !/^\d+$/.test(price)||
                !Number.isSafeInteger(amount)||
                amount<1||
                amount>9999999999
            ){
                setValidation(t(
                    'Enter a valid code and positive integer rate.',
                    'မှန်ကန်သော ကုဒ်နှင့် နှုန်းထား ထည့်ပါ။'
                ))
                return
            }

            input.tariff_code=normalized
            input.price_per_kwh=amount
        }

        setPending(input)
    }

    return <Modal
        compact
        title={row?t('Edit Tariff','နှုန်းထား ပြင်ဆင်ရန်'):t('Add Tariff','နှုန်းထား ထည့်ရန်')}
        close={()=>{if(!busy)close()}}
    >
        <form className="dg-tariff-form" onSubmit={submit}>
            <fieldset disabled={busy||!!pending}>
                <label>
                    {t('Tariff Code','နှုန်းထားကုဒ်')}
                    <input
                        required
                        maxLength={50}
                        pattern="[A-Z0-9][A-Z0-9._-]{0,49}"
                        value={code}
                        readOnly={!!row}
                        onChange={e=>setCode(e.target.value.toUpperCase())}
                    />
                </label>

                <label>
                    {t('Tariff Name','နှုန်းထားအမည်')}
                    <input
                        required
                        maxLength={150}
                        value={name}
                        onChange={e=>setName(e.target.value)}
                    />
                </label>

                <label>
                    {t('Rate','နှုန်းထား')} (MMK/kWh)
                    {row
                        ?<input readOnly value={rateLabel(row.price_per_kwh)}/>
                        :<input
                            required
                            type="number"
                            min={1}
                            max={9999999999}
                            step={1}
                            value={price}
                            onChange={e=>setPrice(e.target.value)}
                        />
                    }
                </label>

                <small className="dg-tariff-note">
                    {t(
                        'The tariff rate cannot be changed after creation.',
                        'ဖန်တီးပြီးသော နှုန်းထားကို ပြောင်းလဲ၍မရပါ။'
                    )}
                </small>

                <label>
                    {t('Description','ဖော်ပြချက်')}
                    <textarea
                        rows={3}
                        maxLength={2000}
                        value={description}
                        onChange={e=>setDescription(e.target.value)}
                    />
                </label>
            </fieldset>

            {(error||validation)&&
                <p role="alert">{error||validation}</p>
            }

            {pending
                ?<div className="dg-tariff-confirm">
                    <strong>{t('Confirm changes?','ပြောင်းလဲမှုကို အတည်ပြုမည်လား။')}</strong>
                    <p>{pending.tariff_name}</p>
                    {!row&&<p>{rateLabel(pending.price_per_kwh!)} MMK/kWh</p>}
                    <footer>
                        <button type="button" disabled={busy} onClick={()=>setPending(null)}>
                            {t('Back','နောက်သို့')}
                        </button>
                        <button type="button" disabled={busy||!!error} onClick={()=>save(pending)}>
                            {busy?t('Saving...','သိမ်းဆည်းနေသည်...'):t('Confirm','အတည်ပြုရန်')}
                        </button>
                    </footer>
                </div>
                :<footer>
                    <button type="button" disabled={busy} onClick={close}>
                        {t('Cancel','မလုပ်တော့ပါ')}
                    </button>
                    <button type="submit" disabled={busy||!!error}>
                        {t('Save','သိမ်းဆည်းရန်')}
                    </button>
                </footer>
            }
        </form>
    </Modal>
}