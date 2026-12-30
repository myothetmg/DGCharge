import {SharedHeader} from '../../ui/SharedHeader';
import React,{useCallback,useState} from 'react';
import {View,Pressable,Modal,BackHandler} from 'react-native';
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
  const [page,setPage]=useState<'main'|'vehicles'|'name'|'language'|'appearance'>('main');
  const [company,setCompany]=useState<string|null>(null);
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
    try{await apiRequest(path,{method,body});if(editingName){setDisplayName(name.trim());setEditingName(false);setPage('main');}if(method==='DELETE')setDetail(null);setForm(null);setRemove(null);reload(x=>x+1);}
    catch(e){const status=(e as {status?:number})?.status;setMessage(status===409?tr('Duplicate plate or vehicle busy.','ယာဉ်နံပါတ် ထပ်နေသည် သို့မဟုတ် အသုံးပြုနေသည်။'):tr('Unable to save. Check details and retry.','သိမ်းဆည်း၍မရပါ။ ပြန်စစ်ဆေးပါ။'));}
    finally{lock.current=false;setSaving(false);}
  }
  const [vehicles,setVehicles]=useState<Vehicle[]|null>(null);
  const [error,setError]=useState(false);
  const [revision,reload]=useState(0);
  useFocusEffect(useCallback(()=>{let live=true;const c=new AbortController();setVehicles(null);setError(false);void (individual?apiRequest<{items:Vehicle[]}>('/drivers/me/vehicles?limit=100',{signal:c.signal}).then(v=>v.items):apiRequest<Vehicle[]>('/driver/vehicles',{signal:c.signal})).then(v=>{if(live)setVehicles(v);}).catch(()=>{if(live)setError(true);});return()=>{live=false;c.abort();};},[revision,individual]));
  const [detail,setDetail]=useState<string|null>(null);
  useFocusEffect(useCallback(()=>{if(!params.vehicleAction||saving||editingName||form||remove)return;if(params.vehicleAction==='add'&&individual){setPage('vehicles');setForm({id:'',plate_number:'',brand:'',model:''});setDetail(null);}else if(params.vehicleAction==='detail'&&typeof params.vehicleId==='string'){setPage('vehicles');setDetail(params.vehicleId);}else if(params.vehicleAction==='list'){setPage('vehicles');setDetail(null);}router.setParams({vehicleAction:'',vehicleId:''});},[params.vehicleAction,params.vehicleId,individual,saving,editingName,form,remove,router]));
  useFocusEffect(useCallback(()=>{if(individual)return;let live=true;void apiRequest<{fleet:null|{company_name:string}}>('/driver/home').then(v=>{if(live)setCompany(v.fleet?.company_name??null);}).catch(()=>{if(live)setCompany(null);});return()=>{live=false;};},[individual]));
  const back=()=>{if(saving)return;setMessage('');if(remove){setRemove(null);return;}if(form){setForm(null);return;}if(detail){setDetail(null);return;}setEditingName(false);setPage('main');};
  useFocusEffect(useCallback(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(page==='main')return false;back();return true;});return()=>sub.remove();},[page,form,detail,remove,saving]));
  const row=(label:string,action:()=>void,extra?:string,icon='›',danger=false)=><Pressable accessibilityRole="button" onPress={action} disabled={saving||session.busy} style={({pressed})=>({minHeight:56,flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:12,backgroundColor:pressed?colors.surfaceSecondary:colors.surface})}><View style={{width:36,height:36,borderRadius:10,backgroundColor:colors.primarySoft,alignItems:'center',justifyContent:'center'}}><AppText style={{fontSize:22,color:danger?colors.danger:colors.primary}}>{icon}</AppText></View><View style={{flex:1}}><AppText style={{color:danger?colors.danger:colors.text,fontWeight:'500'}}>{label}</AppText>{extra&&<AppText variant="caption" tone="muted">{extra}</AppText>}</View><AppText tone="muted">›</AppText></Pressable>;
  const group=(children:React.ReactNode)=><View style={{borderRadius:18,overflow:'hidden',backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border}}>{children}</View>;
  const line=<View style={{height:1,backgroundColor:colors.border,marginLeft:60}}/>;
  const selected=vehicles?.find(v=>v.id===detail);
  const title=page==='main'?t('profile.title'):page==='name'?tr('Edit profile','အကောင့်ပြင်ရန်'):page==='language'?t('profile.language'):page==='appearance'?t('profile.appearance'):form?(form.id?tr('Edit vehicle','ယာဉ်ပြင်ရန်'):tr('Add vehicle','ယာဉ်ထည့်ရန်')):detail?tr('Vehicle details','ယာဉ်အချက်အလက်'):tr('My vehicles','ကျွန်ုပ်၏ယာဉ်များ');
  return <AppScreen header={<SharedHeader back={page==='main'?undefined:back} busy={saving||session.busy} refresh={page==='main'||(page==='vehicles'&&!form)?()=>reload(x=>x+1):undefined} logout={page==='main'?()=>{setLogoutError(false);setConfirmLogout(true);}:undefined}/>} edges={['top','left','right']} contentStyle={{maxWidth:440,gap:18}}>
    <View style={{flexDirection:'row',alignItems:'center',gap:12}}><View style={{flex:1}}><AppText variant="heading">{title}</AppText></View>{page==='vehicles'&&!detail&&!form&&individual&&<Pressable accessibilityRole="button" accessibilityLabel={tr('Add vehicle','ယာဉ်ထည့်ရန်')} onPress={()=>{setMessage('');setForm({id:'',plate_number:'',brand:'',model:''});}} style={{width:44,height:44,borderRadius:22,backgroundColor:colors.primary,alignItems:'center',justifyContent:'center'}}><AppText style={{fontSize:26,color:colors.onPrimary}}>+</AppText></Pressable>}</View>
    {page==='main'&&<><View style={{alignItems:'center',gap:8,paddingVertical:12}}><View style={{width:80,height:80,borderRadius:40,backgroundColor:colors.primarySoft,alignItems:'center',justifyContent:'center',gap:4}}><View style={{width:24,height:24,borderRadius:12,borderWidth:2,borderColor:colors.primary}}/><View style={{width:40,height:22,borderTopLeftRadius:20,borderTopRightRadius:20,borderWidth:2,borderColor:colors.primary}}/></View><AppText variant="title" style={{textAlign:'center'}}>{displayName??session.profile?.full_name??'—'}</AppText><AppText tone="secondary">{session.profile?.phone??'—'}</AppText><View style={{backgroundColor:colors.primarySoft,borderRadius:20,paddingHorizontal:12,paddingVertical:6}}><AppText variant="caption" style={{color:colors.primary}}>{individual?tr('Individual Driver','ကိုယ်ပိုင်ယာဉ်မောင်း'):tr('Fleet Driver','ကုမ္ပဏီယာဉ်မောင်း')}</AppText></View>{!individual&&company&&<AppText>{company}</AppText>}<Pressable accessibilityRole="button" onPress={()=>{setMessage('');setName(displayName??session.profile?.full_name??'');setEditingName(true);setPage('name');}} style={{minHeight:44,justifyContent:'center'}}><AppText style={{color:colors.primary,fontWeight:'600'}}>{tr('Edit profile','အကောင့်ပြင်ရန်')}</AppText></Pressable></View>
    <AppText variant="caption" tone="muted">{tr('ACCOUNT','အကောင့်')}</AppText>{group(row(individual?tr('My vehicles','ကျွန်ုပ်၏ယာဉ်များ'):tr('Assigned vehicles','တာဝန်ပေးယာဉ်များ'),()=>setPage('vehicles'),vehicles===null?undefined:`${vehicles.length}`, '▱'))}
    <AppText variant="caption" tone="muted">{tr('PREFERENCES','ဆက်တင်များ')}</AppText>{group(<>{row(t('profile.language'),()=>setPage('language'),language==='en'?'English':'မြန်မာ','◎')}{line}{row(t('profile.appearance'),()=>setPage('appearance'),preference==='system'?t('profile.system'):preference==='light'?t('profile.light'):t('profile.dark'),'◐')}</>)}
    {group(row(tr('Log out','ထွက်ရန်'),()=>{setLogoutError(false);setConfirmLogout(true);},undefined,'↪',true))}</>}
    {page==='name'&&<><AppInput label={tr('Full name','အမည်')} value={name} onChangeText={setName} maxLength={200}/><AppButton title={tr('Save name','သိမ်းရန်')} disabled={saving||!name.trim()} onPress={()=>void write('/driver/profile','PATCH',{full_name:name})}/></>}
    {page==='language'&&group(<>{row('English',()=>setLanguage('en'),undefined,language==='en'?'✓':'○')}{line}{row('မြန်မာ',()=>setLanguage('my'),undefined,language==='my'?'✓':'○')}</>)}
    {page==='appearance'&&group(<>{(['system','light','dark'] as const).map((p,i)=><React.Fragment key={p}>{i>0&&line}{row(p==='system'?t('profile.system'):p==='light'?t('profile.light'):t('profile.dark'),()=>setPreference(p),undefined,preference===p?'✓':'○')}</React.Fragment>)}</>)}
    {page==='vehicles'&&!form&&<>{error?<><AppText tone="danger">{tr('Unable to load vehicles','ယာဉ်စာရင်း ရယူ၍မရပါ')}</AppText><AppButton title={tr('Retry','ပြန်ကြိုးစားပါ')} onPress={()=>reload(x=>x+1)}/></>:vehicles===null?<AppText>{tr('Loading…','ရယူနေသည်…')}</AppText>:detail?(selected?<><AppCard><AppText variant="title">{[selected.brand,selected.model].filter(Boolean).join(' ')||selected.plate_number}</AppText><AppText>{selected.plate_number}</AppText><AppText tone="muted">{selected.owner_type==='fleet'?tr('Assigned fleet vehicle','ကုမ္ပဏီယာဉ်'):tr('Personal vehicle','ကိုယ်ပိုင်ယာဉ်')}</AppText></AppCard>{individual&&selected.owner_type==='individual_driver'&&group(<>{row(tr('Edit vehicle','ယာဉ်ပြင်ရန်'),()=>setForm({id:selected.id,plate_number:selected.plate_number,brand:selected.brand??'',model:selected.model??''}),undefined,'✎')}{line}{row(tr('Remove vehicle','ယာဉ်ဖယ်ရှားရန်'),()=>setRemove(selected.id),undefined,'×',true)}</>)}</>:<AppText>{tr('Vehicle unavailable','ယာဉ် မရရှိပါ')}</AppText>):vehicles.length===0?<AppText tone="muted">{tr('No vehicles','ယာဉ်မရှိသေးပါ')}</AppText>:vehicles.map(v=><React.Fragment key={v.id}>{group(row([v.brand,v.model].filter(Boolean).join(' ')||v.plate_number,()=>setDetail(v.id),v.plate_number,'▱'))}</React.Fragment>)}{!individual&&<AppText tone="muted">{tr('Company managed vehicles','ကုမ္ပဏီမှ စီမံသောယာဉ်များ')}</AppText>}</>}
    {page==='vehicles'&&form&&individual&&<>{(['plate_number','brand','model'] as const).map(k=><AppInput key={k} label={k==='plate_number'?tr('Plate number','ယာဉ်နံပါတ်'):k==='brand'?tr('Brand','အမှတ်တံဆိပ်'):tr('Model','မော်ဒယ်')} value={form[k]} onChangeText={v=>setForm(old=>old?{...old,[k]:v}:old)} maxLength={k==='plate_number'?30:100}/>)}<AppButton title={tr('Save vehicle','သိမ်းရန်')} disabled={saving||!form.plate_number.trim()} onPress={()=>void write('/drivers/me/vehicles'+(form.id?'/'+form.id:''),form.id?'PATCH':'POST',{plate_number:form.plate_number,brand:form.brand||null,model:form.model||null})}/></>}
    {!!message&&<AppText tone="danger">{message}</AppText>}
    <Modal visible={!!remove||confirmLogout} transparent animationType="fade" onRequestClose={()=>{if(!saving&&!session.busy){setRemove(null);setConfirmLogout(false);}}}><View style={{flex:1,backgroundColor:'rgba(0,0,0,0.45)',justifyContent:'center',alignItems:'center',padding:24}}><View style={{width:'100%',maxWidth:360}}><AppCard><AppText variant="title">{remove?tr('Remove this vehicle?','ယာဉ်ဖယ်ရှားမည်လား။'):tr('Log out?','ထွက်မည်လား။')}</AppText><AppText>{remove?tr('Charging history will be retained.','အားသွင်းမှတ်တမ်း ကျန်ရှိမည်။'):tr('Log out of DGCharge?','DGCharge မှ ထွက်မည်လား။')}</AppText>{logoutError&&confirmLogout&&<AppText tone="danger">{tr('Logout request failed.','ထွက်ရန် တောင်းဆိုမှု မအောင်မြင်ပါ။')}</AppText>}{remove&&!!message&&<AppText tone="danger">{message}</AppText>}<AppButton variant="danger" title={remove?tr('Confirm removal','အတည်ပြုရန်'):tr('Log out','ထွက်ရန်')} disabled={saving||session.busy} onPress={()=>{if(remove&&individual){void write('/drivers/me/vehicles/'+remove,'DELETE');}else if(confirmLogout){void session.logout().then(()=>setConfirmLogout(false)).catch(()=>setLogoutError(true));}}}/><AppButton variant="outline" title={tr('Cancel','မလုပ်တော့ပါ')} disabled={saving||session.busy} onPress={()=>{setRemove(null);setConfirmLogout(false);setMessage('');}}/></AppCard></View></View></Modal>
  </AppScreen>;
}
