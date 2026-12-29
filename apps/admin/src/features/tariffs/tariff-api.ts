export type Tariff = {
    id:string
    tariff_code:string
    tariff_name:string
    price_per_kwh:string|number
    currency_code:string
    status:'active'|'inactive'
    description:string|null
    created_at?:string
    updated_at?:string
    revision?:string
}

export type TariffList = {
    items:Tariff[]
    pagination:{
        page:number
        limit:number
        total:number
        total_pages:number
    }
    summary?:{
        total:number
        active:number
        inactive:number
    }
}

export type TariffInput = {
    tariff_code?:string
    tariff_name:string
    price_per_kwh?:number
    description:string|null
}

export async function tariffApi<T>(
    token:string,
    path='',
    method='GET',
    body?:object,
    signal?:AbortSignal
):Promise<T>{
    const timeout=AbortSignal.timeout(15000)

    const response=await fetch(
        '/api/v1/tariffs'+path,
        {
            method,
            headers:{
                Authorization:'Bearer '+token,
                Accept:'application/json',
                ...(body?{
                    'Content-Type':'application/json'
                }:{})
            },
            credentials:'same-origin',
            cache:'no-store',
            redirect:'error',
            signal:signal
                ?AbortSignal.any([signal,timeout])
                :timeout,
            body:body
                ?JSON.stringify(body)
                :undefined
        }
    )

    const json=await response.json()

    if(!response.ok||json.success!==true){
        throw new Error(String(response.status))
    }

    return json.data as T
}

export function rateLabel(value:string|number){
    const n=Number(value)
    return Number.isFinite(n)
        ?n.toLocaleString('en-US')
        :'—'
}

export function validRevision(value:unknown){
    return typeof value==='string' &&
        /^[a-f0-9]{64}$/.test(value)
}

export function errorLabel(error:unknown,my:boolean){
    const code=error instanceof Error
        ?error.message
        :''

    const t=(en:string,mm:string)=>my?mm:en

    switch(code){
        case '400':
            return t(
                'Invalid tariff information.',
                'နှုန်းထားအချက်အလက် မမှန်ကန်ပါ။'
            )
        case '401':
            return t(
                'Session expired. Sign in again.',
                'Session သက်တမ်းကုန်ပါပြီ။'
            )
        case '403':
            return t(
                'Access denied.',
                'လုပ်ပိုင်ခွင့်မရှိပါ။'
            )
        case '404':
            return t(
                'Tariff not found.',
                'နှုန်းထား မတွေ့ပါ။'
            )
        case '409':
            return t(
                'Conflict or protected tariff. Refresh and review assignments.',
                'နှုန်းထား ပြောင်းလဲထားခြင်း သို့မဟုတ် ချိတ်ဆက်ထားခြင်းရှိပါသည်။ ပြန်လည်စစ်ဆေးပါ။'
            )
        default:
            return t(
                'Request could not be confirmed. Refresh before retrying.',
                'လုပ်ဆောင်မှုကို အတည်မပြုနိုင်ပါ။ ပြန်လည်စစ်ဆေးပါ။'
            )
    }
}