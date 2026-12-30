import React, { useState } from 'react';
import { useRouter, useFocusEffect, type Href } from 'expo-router';
import { AppScreen, AppText, AppCard, AppButton, AppInput } from '../../ui';
import { useLanguage } from '../../i18n';
import { normalizeMyanmarPhone } from '../../features/auth';
export default function Screen() {
 const router = useRouter();
 const { language, setLanguage, t } = useLanguage();
 const my = language === 'my';
 const tr = (en: string, mm: string) => my ? mm : en;
 const [phone, setPhone] = useState('');
 const [otp, setOtp] = useState('');
 const [submitted, setSubmitted] = useState(false);
 const [notice, setNotice] = useState(false);
 useFocusEffect(React.useCallback(() => () => { setPhone(''); setOtp(''); setSubmitted(false); setNotice(false); }, []));
 const go = (path: Href) => { setOtp(''); router.push(path); };
 const reset = () => { setSubmitted(false); setNotice(false); };

 return <AppScreen>
 <AppButton title={t('common.back')} variant="outline" onPress={() => router.replace('/(auth)/login' as Href)} />
 <AppButton title={my ? 'English' : 'မြန်မာ'} variant="outline" onPress={() => setLanguage(my ? 'en' : 'my')} />
 <AppText variant="heading">DGCharge</AppText>
 <AppText variant="heading">{tr('Forgot Password','စကားဝှက် ပြန်လည်ရယူရန်')}</AppText>
 <AppText tone="secondary">{tr('Development preview. Use sample data only.','စမ်းသပ်ရန်သာ ဖြစ်ပါသည်။ အချက်အလက်အစစ် မထည့်ပါနှင့်။')}</AppText>
 <AppCard><AppInput label={tr('Phone Number (+95)','ဖုန်းနံပါတ် (+95)')} value={phone} onChangeText={v => {setPhone(v); reset();}} keyboardType="phone-pad" autoComplete="tel" maxLength={32} error={submitted && !normalizeMyanmarPhone(phone) ? tr('Enter a valid Myanmar mobile number.','မှန်ကန်သော ဖုန်းနံပါတ် ထည့်ပါ။') : undefined} /><AppButton title={tr("Validate Phone","ဖုန်းနံပါတ် စစ်ဆေးရန်")} onPress={() => {setSubmitted(true);setNotice(!!normalizeMyanmarPhone(phone));}}  /><AppButton title={tr("Request OTP (not connected)","OTP ရယူရန် (မချိတ်ဆက်ရသေးပါ)")} disabled />
 {notice && <AppText tone="secondary">{tr('Format valid. No server request was sent.','အချက်အလက်ပုံစံ မှန်ကန်ပါသည်။ Server သို့ မပို့ရသေးပါ။')}</AppText>}
 </AppCard><AppButton title={tr("Preview OTP Screen","OTP စာမျက်နှာ နမူနာ")} onPress={() => go('/(auth)/verify-otp' as Href)} variant="outline" /></AppScreen>;
}
