import React,{useCallback,useState} from 'react';
import {View} from 'react-native';
import {useFocusEffect,useLocalSearchParams,useRouter} from 'expo-router';
import {apiRequest} from '../../core';
import {useSession} from '../../features/auth/session';
type Vehicle={id:string;plate_number:string;brand:string|null;model:string|null;owner_type:string};

import {
  AppScreen,
  AppInput,
  AppText,
  AppCard,
  AppButton,
  Divider,
  useAppTheme,
} from '../../ui';

import { useLanguage } from '../../i18n';

export default function ProfileScreen() {
  const {
    colors,
    preference,
    setPreference,
  } = useAppTheme();

  const {
    language,
    setLanguage,
    t,
  } = useLanguage();

  const session=useSession();
  const router=useRouter();
  const params=useLocalSearchParams<{vehicleAction?:string;vehicleId?:string}>();
  const tr=(en:string,my:string)=>language==='my'?my:en;
  const individual=session.profile?.driver_type==='individual';
  const [confirmLogout,setConfirmLogout]=useState(false);
  const [logoutError,setLogoutError]=useState(false);
  const [name,setName]=useState('');
  const [editingName,setEditingName]=useState(false);
  const [displayName,setDisplayName]=useState<string|null>(null);
  const [form,setForm]=useState<{id:string;plate_number:string;brand:string;model:string}|null>(null);
  const [remove,setRemove]=useState<string|null>(null);
  const [saving,setSaving]=useState(false);
  const lock=React.useRef(false);
  const [message,setMessage]=useState('');
  async function write(path:string,method:'POST'|'PATCH'|'DELETE',body?:unknown){
    if(lock.current)return;lock.current=true;setSaving(true);setMessage('');
    try{await apiRequest(path,{method,body});if(editingName){setDisplayName(name.trim());setEditingName(false);}setForm(null);setRemove(null);reload(x=>x+1);}
    catch(e){const status=(e as {status?:number})?.status;setMessage(status===409?tr('Duplicate plate or vehicle busy.','ယာဉ်နံပါတ် ထပ်နေသည် သို့မဟုတ် အသုံးပြုနေသည်။'):tr('Unable to save. Check details and retry.','သိမ်းဆည်း၍မရပါ။ ပြန်စစ်ဆေးပါ။'));}
    finally{lock.current=false;setSaving(false);}
  }
  const [vehicles,setVehicles]=useState<Vehicle[]|null>(null);
  const [error,setError]=useState(false);
  const [revision,reload]=useState(0);
  useFocusEffect(useCallback(()=>{let live=true;const c=new AbortController();setVehicles(null);setError(false);void (individual?apiRequest<{items:Vehicle[]}>('/drivers/me/vehicles?limit=100',{signal:c.signal}).then(v=>v.items):apiRequest<Vehicle[]>('/driver/vehicles',{signal:c.signal})).then(v=>{if(live)setVehicles(v);}).catch(()=>{if(live)setError(true);});return()=>{live=false;c.abort();};},[revision,individual]));
  const [detail,setDetail]=useState<string|null>(null);
  useFocusEffect(useCallback(()=>{if(!params.vehicleAction||saving||editingName||form||remove)return;if(params.vehicleAction==='add'&&individual){setForm({id:'',plate_number:'',brand:'',model:''});setDetail(null);}else if(params.vehicleAction==='detail'&&typeof params.vehicleId==='string'){setDetail(params.vehicleId);}router.setParams({vehicleAction:'',vehicleId:''});},[params.vehicleAction,params.vehicleId,individual,saving,editingName,form,remove,router]));
  return (
    <AppScreen edges={['top', 'left', 'right']}>
      <AppText variant="heading">
        {t('profile.title')}
      </AppText>

      {detail&&<AppCard><AppText variant="subtitle">{tr('Vehicle details','ယာဉ်အချက်အလက်')}</AppText>{vehicles===null?<AppText>{tr('Loading…','ရယူနေသည်…')}</AppText>:vehicles.filter(v=>v.id===detail).length===0?<AppText>{tr('Vehicle unavailable','ယာဉ် မရရှိပါ')}</AppText>:vehicles.filter(v=>v.id===detail).map(v=><React.Fragment key={v.id}><AppText>{[v.brand,v.model].filter(Boolean).join(' ')||v.plate_number}</AppText><AppText>{v.plate_number}</AppText><AppText>{v.owner_type==='fleet'?tr('Assigned fleet vehicle','ကုမ္ပဏီယာဉ်'):tr('Personal vehicle','ကိုယ်ပိုင်ယာဉ်')}</AppText></React.Fragment>)}<AppButton variant="outline" title={tr('Close','ပိတ်ရန်')} onPress={()=>setDetail(null)}/></AppCard>}
      <AppCard>
        <AppText variant="subtitle">
          {t('profile.account')}
        </AppText>

        <View style={{backgroundColor:colors.primarySoft,padding:16,borderRadius:14,gap:6}}>
        <AppText variant="title">
          {displayName??session.profile?.full_name??'—'}
        </AppText>
        <AppText>{session.profile?.phone??'—'}</AppText>
        <AppText>{session.profile?.driver_type==='fleet'?tr('Fleet Driver','ကုမ္ပဏီယာဉ်မောင်း'):tr('Individual Driver','ကိုယ်ပိုင်ယာဉ်မောင်း')}</AppText></View>
        {editingName?<><AppInput label={tr('Full name','အမည်')} value={name} onChangeText={setName} maxLength={200}/><AppButton title={tr('Save name','သိမ်းရန်')} disabled={saving||!name.trim()} onPress={()=>void write('/driver/profile','PATCH',{full_name:name})}/><AppButton title={tr('Cancel','မလုပ်တော့ပါ')} disabled={saving} onPress={()=>setEditingName(false)}/></>:<AppButton title={tr('Edit name','အမည်ပြင်ရန်')} disabled={saving||!!form||!!remove} onPress={()=>{setName(displayName??session.profile?.full_name??'');setEditingName(true);}}/>}
        {!!message&&<AppText tone="danger">{message}</AppText>}
      </AppCard>
      <AppCard>
        <AppText variant="subtitle">{tr('My Vehicles','ကျွန်ုပ်၏ယာဉ်များ')}</AppText>
        {error?<><AppText tone="danger">{tr('Unable to load vehicles','ယာဉ်စာရင်း ရယူ၍မရပါ')}</AppText><AppButton title={tr('Retry','ပြန်ကြိုးစားပါ')} onPress={()=>reload(x=>x+1)}/></>:vehicles===null?<AppText>{tr('Loading…','ရယူနေသည်…')}</AppText>:vehicles.length===0?<AppText tone="muted">{tr('No vehicles','ယာဉ်မရှိသေးပါ')}</AppText>:vehicles.map(v=><AppCard key={v.id}><AppText variant="subtitle">{[v.brand,v.model].filter(Boolean).join(' ')||v.plate_number}</AppText><AppText tone="secondary">{v.plate_number}</AppText><AppText tone="muted">{v.owner_type==='fleet'?tr('Assigned fleet vehicle','ကုမ္ပဏီသတ်မှတ်ယာဉ်'):tr('Personal vehicle','ကိုယ်ပိုင်ယာဉ်')}</AppText>{individual&&v.owner_type==='individual_driver'&&<><AppButton title={tr('Edit','ပြင်ရန်')} disabled={saving||editingName||!!form||!!remove} onPress={()=>setForm({id:v.id,plate_number:v.plate_number,brand:v.brand??'',model:v.model??''})}/><AppButton variant="danger" title={tr('Remove','ဖယ်ရှားရန်')} disabled={saving||editingName||!!form||!!remove} onPress={()=>setRemove(v.id)}/></>}</AppCard>)}
        {individual&&<>
          <AppButton title={tr('Add vehicle','ယာဉ်ထည့်ရန်')} disabled={saving||editingName||!!form||!!remove} onPress={()=>setForm({id:'',plate_number:'',brand:'',model:''})}/>
          {form&&<AppCard>{(['plate_number','brand','model'] as const).map(k=><AppInput key={k} label={k==='plate_number'?tr('Plate number','ယာဉ်နံပါတ်'):k==='brand'?tr('Brand','အမှတ်တံဆိပ်'):tr('Model','မော်ဒယ်')} value={form[k]} onChangeText={v=>setForm(old=>old?{...old,[k]:v}:old)} maxLength={k==='plate_number'?30:100}/>)}<AppButton title={tr('Save vehicle','သိမ်းရန်')} disabled={saving||!form.plate_number.trim()} onPress={()=>void write('/drivers/me/vehicles'+(form.id?'/'+form.id:''),form.id?'PATCH':'POST',{plate_number:form.plate_number,brand:form.brand||null,model:form.model||null})}/><AppButton title={tr('Cancel','မလုပ်တော့ပါ')} disabled={saving} onPress={()=>setForm(null)}/></AppCard>}
          {remove&&<AppCard><AppText>{tr('Remove this vehicle? Charging history will be retained.','ယာဉ်ဖယ်ရှားမည်လား။ အားသွင်းမှတ်တမ်း ကျန်ရှိမည်။')}</AppText><AppButton variant="danger" title={tr('Confirm removal','အတည်ပြုရန်')} disabled={saving} onPress={()=>void write('/drivers/me/vehicles/'+remove,'DELETE')}/><AppButton title={tr('Cancel','မလုပ်တော့ပါ')} disabled={saving} onPress={()=>setRemove(null)}/></AppCard>}
        </>}
        {!individual&&<AppText tone="muted">{tr('Company managed vehicles','ကုမ္ပဏီမှ စီမံသောယာဉ်များ')}</AppText>}
        {!!message&&<AppText tone="danger">{message}</AppText>}
      </AppCard>

      <AppCard>
        <AppText variant="subtitle">
          {t('profile.appearance')}
        </AppText>

        <AppText tone="secondary">
          {t('profile.themeDescription')}
        </AppText>

        <Divider />

        <AppButton
          title={t('profile.system')}
          variant={
            preference === 'system'
              ? 'primary'
              : 'outline'
          }
          onPress={() => setPreference('system')}
        />

        <AppButton
          title={t('profile.light')}
          variant={
            preference === 'light'
              ? 'primary'
              : 'outline'
          }
          onPress={() => setPreference('light')}
        />

        <AppButton
          title={t('profile.dark')}
          variant={
            preference === 'dark'
              ? 'primary'
              : 'outline'
          }
          onPress={() => setPreference('dark')}
        />
      </AppCard>

      <AppCard>
        <AppText variant="subtitle">
          {t('profile.language')}
        </AppText>

        <AppText tone="secondary">
          {t('profile.languageDescription')}
        </AppText>

        <Divider />

        <AppButton
          title="English"
          variant={
            language === 'en'
              ? 'primary'
              : 'outline'
          }
          accessibilityState={{
            selected: language === 'en',
          }}
          onPress={() => setLanguage('en')}
        />

        <AppButton
          title="မြန်မာ"
          variant={
            language === 'my'
              ? 'primary'
              : 'outline'
          }
          accessibilityState={{
            selected: language === 'my',
          }}
          onPress={() => setLanguage('my')}
        />
      </AppCard>
      <AppCard><AppButton variant="danger" title={tr('Logout','ထွက်ရန်')} disabled={session.busy} onPress={()=>{setLogoutError(false);setConfirmLogout(true);}}/>{confirmLogout&&<><AppText>{tr('Log out of DGCharge?','DGCharge မှ ထွက်မည်လား။')}</AppText>{logoutError&&<AppText tone="danger">{tr('Logout request failed.','ထွက်ရန် တောင်းဆိုမှု မအောင်မြင်ပါ။')}</AppText>}<AppButton variant="danger" title={tr('Confirm logout','အတည်ပြုရန်')} disabled={session.busy} onPress={()=>{void session.logout().then(()=>setConfirmLogout(false)).catch(()=>setLogoutError(true));}}/><AppButton variant="outline" title={tr('Cancel','မလုပ်တော့ပါ')} disabled={session.busy} onPress={()=>setConfirmLogout(false)}/></>}</AppCard>
    </AppScreen>
  );
}
