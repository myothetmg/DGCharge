import React,{useCallback,useState} from 'react';
import {View} from 'react-native';
import {useFocusEffect,useRouter} from 'expo-router';
import {useLanguage} from '../../i18n';
import {apiRequest} from '../../core';
import {AppScreen,AppText,AppCard,AppButton} from '../../ui';
import {brand} from '../../design-system';
type Home={driver:{full_name:string;driver_type:string};wallet:null|{wallet_status:string;account_status:string|null;available_balance:string|null;held_balance:string|null};fleet:null|{company_name:string};vehicles:{id:string;plate_number:string;brand:string|null;model:string|null}[];active_sessions:{id:string;session_status:string;energy_consumed_kwh:string|null}[];stations:{id:string;station_name:string;city:string;address_line:string}[]};
export default function HomeScreen(){
 const {language,t}=useLanguage();const router=useRouter();const tr=(en:string,my:string)=>language==='my'?my:en;
 const [data,setData]=useState<Home|null>(null);const [error,setError]=useState(false);const [revision,reload]=useState(0);
 useFocusEffect(useCallback(()=>{let live=true;const controller=new AbortController();setData(null);setError(false);void apiRequest<Home>('/driver/home',{signal:controller.signal}).then(x=>{if(live)setData(x);}).catch(()=>{if(live)setError(true);});return()=>{live=false;controller.abort();};},[revision]));
 return <AppScreen edges={['top','left','right']}>
 <AppText variant="heading" style={{fontStyle:'italic',fontWeight:'800'}}><AppText variant="heading" style={{color:brand.primary,fontStyle:'italic',fontWeight:'800'}}>DG</AppText>Charge</AppText>
 <AppText variant="title">{data?`${tr('Hello','မင်္ဂလာပါ')}, ${data.driver.full_name}`:t('home.ready')}</AppText>
 {error?<AppCard><AppText tone="danger">{tr('Dashboard unavailable','အချက်အလက် ရယူ၍မရပါ')}</AppText><AppButton title={tr('Retry','ပြန်ကြိုးစားပါ')} onPress={()=>reload(x=>x+1)}/></AppCard>:!data?<AppText>{tr('Loading…','ရယူနေသည်…')}</AppText>:<>
 <AppCard style={{backgroundColor:brand.primaryDark,borderColor:brand.primaryDark}}><AppText style={{color:'#D1FAE5'}}>{t('home.balance')}</AppText><AppText variant="display" style={{color:'#FFFFFF'}}>{data.wallet?.wallet_status==='active'&&data.wallet.account_status==='active'&&data.wallet.available_balance!==null?`${data.wallet.available_balance.replace(/\B(?=(\d{3})+(?!\d))/g,',')} MMK`:'— MMK'}</AppText><AppText style={{color:'#D1FAE5'}}>{!data.wallet?tr('Wallet not created','Wallet မရှိသေးပါ'):data.wallet.wallet_status==='active'&&data.wallet.account_status==='active'?tr('Personal wallet','ကိုယ်ပိုင် Wallet'):tr('Wallet unavailable','Wallet အသုံးမပြုနိုင်ပါ')}</AppText></AppCard>
 <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{([{label:t('home.findStations'),path:'/stations'},{label:t('home.scan'),path:'/scan'},{label:tr('My vehicles','ကျွန်ုပ်၏ယာဉ်များ'),path:'/profile'},{label:tr('Activity','မှတ်တမ်း'),path:'/activity'}] as const).map(x=><View key={x.path} style={{flexBasis:'46%',flexGrow:1}}><AppButton title={x.label} variant={x.path==='/scan'?'primary':'outline'} onPress={()=>router.navigate(x.path)}/></View>)}</View>
 {data.driver.driver_type==='fleet'&&<AppCard><AppText variant="subtitle">{data.fleet?.company_name??tr('Fleet membership unavailable','Fleet အဖွဲ့ဝင်မှု မရရှိပါ')}</AppText><AppText tone="muted">{tr('Company allowance not yet connected','ကုမ္ပဏီ သုံးစွဲခွင့် မချိတ်ဆက်ရသေးပါ')}</AppText></AppCard>}
 <AppText variant="subtitle">{tr('My vehicles','ကျွန်ုပ်၏ယာဉ်များ')}</AppText>{data.vehicles.length?data.vehicles.map(v=><AppCard key={v.id}><AppText>{v.plate_number}</AppText><AppText tone="muted">{[v.brand,v.model].filter(Boolean).join(' ')}</AppText></AppCard>):<AppText tone="muted">{tr('No vehicles','ယာဉ်မရှိသေးပါ')}</AppText>}
 <AppText variant="subtitle">{tr('Charging sessions','အားသွင်းမှုများ')}</AppText>{data.active_sessions.length?data.active_sessions.map(s=><AppCard key={s.id}><AppText>{s.session_status}</AppText><AppText>{s.energy_consumed_kwh??'—'} kWh</AppText></AppCard>):<AppText tone="muted">{tr('No current sessions found','လက်ရှိအားသွင်းမှု မတွေ့ပါ')}</AppText>}
 <AppText variant="subtitle">{tr('Stations','အားသွင်းစခန်းများ')}</AppText>{data.stations.map(s=><AppCard key={s.id}><AppText>{s.station_name}</AppText><AppText tone="muted">{s.address_line}, {s.city}</AppText></AppCard>)}{!data.stations.length&&<AppText>{tr('No stations found','စခန်းမတွေ့ပါ')}</AppText>}<AppText tone="muted">{tr('Distance and live availability not yet connected','အကွာအဝေးနှင့် လက်ရှိရရှိနိုင်မှု မချိတ်ဆက်ရသေးပါ')}</AppText>
 </>}
 <AppButton title={tr('Refresh','ပြန်လည်ရယူပါ')} variant="outline" onPress={()=>reload(x=>x+1)}/>
 </AppScreen>;
}
