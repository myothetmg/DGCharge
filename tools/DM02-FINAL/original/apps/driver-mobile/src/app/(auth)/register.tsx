import React, { useState } from 'react';
import { useRouter, useFocusEffect, type Href } from 'expo-router';
import { AppScreen, AppText, AppCard, AppButton, AppInput } from '../../ui';
import { useLanguage } from '../../i18n';
import { normalizeMyanmarPhone, validateRegistration } from '../../features/auth';
export default function Screen() {
 const router = useRouter();
 const { language, setLanguage, t } = useLanguage();
 const my = language === 'my';
 const tr = (en: string, mm: string) => my ? mm : en;
 const [phone, setPhone] = useState('');
 const [password, setPassword] = useState('');
 const [name, setName] = useState('');
 const [confirmation, setConfirmation] = useState('');
 const [otp, setOtp] = useState('');
 const [submitted, setSubmitted] = useState(false);
 const [notice, setNotice] = useState(false);
 useFocusEffect(React.useCallback(() => () => { setPhone(''); setPassword(''); setName(''); setConfirmation(''); setOtp(''); setSubmitted(false); setNotice(false); }, []));
 const go = (path: Href) => { setPassword(''); setConfirmation(''); setOtp(''); router.push(path); };
 const reset = () => { setSubmitted(false); setNotice(false); };
const result = validateRegistration(name,phone,password,confirmation);
 return <AppScreen>
 <AppButton title={t('common.back')} variant="outline" onPress={() => router.replace('/(auth)/welcome' as Href)} />
 <AppButton title={my ? 'English' : 'မြန်မာ'} variant="outline" onPress={() => setLanguage(my ? 'en' : 'my')} />
 <AppText variant="heading">DGCharge</AppText>
 <AppText variant="heading">{tr('Create Account','အကောင့်အသစ်ဖွင့်ရန်')}</AppText>
 <AppText tone="secondary">{tr('Development preview. Use sample data only.','စမ်းသပ်ရန်သာ ဖြစ်ပါသည်။ အချက်အလက်အစစ် မထည့်ပါနှင့်။')}</AppText>
 <AppCard><AppInput label={tr('Full Name','အမည်အပြည့်အစုံ')} value={name} onChangeText={v => {setName(v);reset();}} maxLength={120} error={submitted && !result.name ? tr('Enter your name.','အမည်ထည့်ပါ။') : undefined} /><AppInput label={tr('Phone Number (+95)','ဖုန်းနံပါတ် (+95)')} value={phone} onChangeText={v => {setPhone(v); reset();}} keyboardType="phone-pad" autoComplete="tel" maxLength={32} error={submitted && !normalizeMyanmarPhone(phone) ? tr('Enter a valid Myanmar mobile number.','မှန်ကန်သော ဖုန်းနံပါတ် ထည့်ပါ။') : undefined} /><AppInput label={tr('Password','စကားဝှက်')} value={password} onChangeText={v => {setPassword(v); reset();}} password maxLength={128} showPasswordLabel={t('common.show')} hidePasswordLabel={t('common.hide')} error={submitted && (!result.password) ? tr('Check password requirements.','စကားဝှက် ပြန်စစ်ပါ။') : undefined} /><AppInput label={tr('Confirm Password','စကားဝှက်အတည်ပြုရန်')} value={confirmation} onChangeText={v => {setConfirmation(v); reset();}} password maxLength={128} showPasswordLabel={t('common.show')} hidePasswordLabel={t('common.hide')} error={submitted && (!result.confirmation) ? tr('Check password requirements.','စကားဝှက် ပြန်စစ်ပါ။') : undefined} /><AppText>{tr('Use 15–128 characters (provisional).','စကားဝှက် ၁၅ မှ ၁၂၈ လုံးအတွင်း ထည့်ပါ။')}</AppText><AppButton title={tr("Continue","ဆက်လုပ်ရန်")} onPress={() => {setSubmitted(true);if(result.name && result.phone && result.password && result.confirmation){setPassword('');setConfirmation('');setSubmitted(false);setNotice(true);}}}  />
 {notice && <AppText tone="secondary">{tr('Format valid. No server request was sent.','အချက်အလက်ပုံစံ မှန်ကန်ပါသည်။ Server သို့ မပို့ရသေးပါ။')}</AppText>}
 </AppCard><AppButton title={tr("Preview OTP Screen","OTP စာမျက်နှာ နမူနာ")} onPress={() => go('/(auth)/verify-otp' as Href)} variant="outline" /><AppButton title={tr("Sign In","အကောင့်ဝင်ရန်")} onPress={() => go('/(auth)/login' as Href)} variant="outline" /><AppText>{tr('Fleet accounts are created by your manager or administrator.','Fleet Account ကို Manager သို့မဟုတ် Admin က ဖွင့်ပေးပါမည်။')}</AppText></AppScreen>;
}
