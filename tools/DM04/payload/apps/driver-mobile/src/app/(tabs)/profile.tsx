import React,{useCallback,useState} from 'react';
import {useFocusEffect} from 'expo-router';
import {apiRequest} from '../../core';
import {useSession} from '../../features/auth/session';
type Vehicle={id:string;plate_number:string;brand:string|null;model:string|null;owner_type:string};

import {
  AppScreen,
  AppText,
  AppCard,
  AppButton,
  Divider,
  useAppTheme,
} from '../../ui';

import { useLanguage } from '../../i18n';

export default function ProfileScreen() {
  const {
    preference,
    setPreference,
  } = useAppTheme();

  const {
    language,
    setLanguage,
    t,
  } = useLanguage();

  const session=useSession();
  const tr=(en:string,my:string)=>language==='my'?my:en;
  const [vehicles,setVehicles]=useState<Vehicle[]|null>(null);
  const [error,setError]=useState(false);
  const [revision,reload]=useState(0);
  useFocusEffect(useCallback(()=>{let live=true;const c=new AbortController();setVehicles(null);setError(false);void apiRequest<Vehicle[]>('/driver/vehicles',{signal:c.signal}).then(v=>{if(live)setVehicles(v);}).catch(()=>{if(live)setError(true);});return()=>{live=false;c.abort();};},[revision]));
  return (
    <AppScreen edges={['top', 'left', 'right']}>
      <AppText variant="heading">
        {t('profile.title')}
      </AppText>

      <AppCard>
        <AppText variant="subtitle">
          {t('profile.account')}
        </AppText>

        <AppText tone="muted">
          {session.profile?.full_name??'—'}
        </AppText>
        <AppText>{session.profile?.phone??'—'}</AppText>
        <AppText>{session.profile?.driver_type==='fleet'?tr('Fleet Driver','ကုမ္ပဏီယာဉ်မောင်း'):tr('Individual Driver','ကိုယ်ပိုင်ယာဉ်မောင်း')}</AppText>
      </AppCard>
      <AppCard>
        <AppText variant="subtitle">{tr('My Vehicles','ကျွန်ုပ်၏ယာဉ်များ')}</AppText>
        {error?<><AppText tone="danger">{tr('Unable to load vehicles','ယာဉ်စာရင်း ရယူ၍မရပါ')}</AppText><AppButton title={tr('Retry','ပြန်ကြိုးစားပါ')} onPress={()=>reload(x=>x+1)}/></>:vehicles===null?<AppText>{tr('Loading…','ရယူနေသည်…')}</AppText>:vehicles.length===0?<AppText tone="muted">{tr('No vehicles','ယာဉ်မရှိသေးပါ')}</AppText>:vehicles.map(v=><AppCard key={v.id}><AppText>{v.plate_number}</AppText><AppText>{[v.brand,v.model].filter(Boolean).join(' ')}</AppText><AppText tone="muted">{v.owner_type==='fleet'?tr('Assigned fleet vehicle','ကုမ္ပဏီသတ်မှတ်ယာဉ်'):tr('Personal vehicle','ကိုယ်ပိုင်ယာဉ်')}</AppText></AppCard>)}
        <AppText tone="muted">{tr('Vehicle editing is not enabled yet.','ယာဉ်ပြင်ဆင်မှု မဖွင့်ရသေးပါ။')}</AppText>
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
      <AppButton variant="danger" title={tr('Logout','ထွက်ရန်')} disabled={session.busy} onPress={()=>{void session.logout().catch(()=>{});}} />
    </AppScreen>
  );
}
