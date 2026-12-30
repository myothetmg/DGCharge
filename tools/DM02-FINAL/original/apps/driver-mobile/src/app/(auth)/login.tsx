import React, { useState } from 'react';
import { useRouter, useFocusEffect, type Href } from 'expo-router';
import { AppScreen, AppText, AppCard, AppButton, AppInput } from '../../ui';
import { useLanguage } from '../../i18n';
import { normalizeMyanmarPhone, validateLogin } from '../../features/auth';
import {useSession,authMessage} from '../../features/auth/session';
export default function Screen() {
 const session=useSession();
 const [failure,setFailure]=useState('');
 const router = useRouter();
 const { language, setLanguage, t } = useLanguage();
 const my = language === 'my';
 const tr = (en: string, mm: string) => my ? mm : en;
 const [phone, setPhone] = useState('');
 const [password, setPassword] = useState('');
 const [submitted, setSubmitted] = useState(false);
 const [notice, setNotice] = useState(false);
 useFocusEffect(React.useCallback(() => () => { setPhone(''); setPassword(''); setSubmitted(false); setNotice(false); }, []));
 const go = (path: Href) => { setPassword(''); router.push(path); };
 const reset = () => { setSubmitted(false); setNotice(false); };
const result = validateLogin(phone,password);
 return <AppScreen>
 <AppButton title={t('common.back')} variant="outline" onPress={() => router.replace('/(auth)/welcome' as Href)} />
 <AppButton title={my ? 'English' : 'မြန်မာ'} variant="outline" onPress={() => setLanguage(my ? 'en' : 'my')} />
 <AppText variant="heading">DGCharge</AppText>
 <AppText variant="heading">{tr('Sign In','အကောင့်ဝင်ရန်')}</AppText>
 <AppText tone="secondary">{tr('Development preview. Use sample data only.','စမ်းသပ်ရန်သာ ဖြစ်ပါသည်။ အချက်အလက်အစစ် မထည့်ပါနှင့်။')}</AppText>
 <AppCard><AppInput label={tr('Phone Number (+95)','ဖုန်းနံပါတ် (+95)')} value={phone} onChangeText={v => {setPhone(v); reset();}} keyboardType="phone-pad" autoComplete="tel" maxLength={32} error={submitted && !normalizeMyanmarPhone(phone) ? tr('Enter a valid Myanmar mobile number.','မှန်ကန်သော ဖုန်းနံပါတ် ထည့်ပါ။') : undefined} /><AppInput label={tr('Password','စကားဝှက်')} value={password} onChangeText={v => {setPassword(v); reset();}} password maxLength={128} showPasswordLabel={t('common.show')} hidePasswordLabel={t('common.hide')} error={submitted && (!result.passwordValid) ? tr('Check password requirements.','စကားဝှက် ပြန်စစ်ပါ။') : undefined} /><AppButton title={tr("Sign In","အကောင့်ဝင်ရန်")} loading={session.busy} onPress={() => {setSubmitted(true);setFailure('');if(result.phone && result.passwordValid){const p=password;setPassword('');void session.login(result.phone,p).catch(e=>setFailure(authMessage(e)));}}}  />
 {failure ? <AppText tone="danger">{failure}</AppText> : null}{notice && <AppText tone="secondary">{tr('Format valid. No server request was sent.','အချက်အလက်ပုံစံ မှန်ကန်ပါသည်။ Server သို့ မပို့ရသေးပါ။')}</AppText>}
 </AppCard><AppButton title={tr("Forgot Password?","စကားဝှက်မေ့နေပါသလား?")} onPress={() => go('/(auth)/forgot-password' as Href)} variant="outline" /><AppButton title={tr("Create Account","အကောင့်အသစ်ဖွင့်ရန်")} onPress={() => go('/(auth)/register' as Href)} variant="outline" /><AppText>{tr('Fleet drivers: use your company account.','Fleet Driver များ ကုမ္ပဏီအကောင့်ကို အသုံးပြုပါ။')}</AppText></AppScreen>;
}
