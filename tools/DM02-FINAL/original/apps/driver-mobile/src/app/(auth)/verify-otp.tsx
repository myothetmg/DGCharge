import React, { useState } from 'react';
import { useRouter, useFocusEffect, type Href } from 'expo-router';
import { AppScreen, AppText, AppCard, AppButton, AppInput } from '../../ui';
import { useLanguage } from '../../i18n';
import { validOtp } from '../../features/auth';
export default function Screen() {
 const router = useRouter();
 const { language, setLanguage, t } = useLanguage();
 const my = language === 'my';
 const tr = (en: string, mm: string) => my ? mm : en;
 const [otp, setOtp] = useState('');
 const [submitted, setSubmitted] = useState(false);
 const [notice, setNotice] = useState(false);
 useFocusEffect(React.useCallback(() => () => { setOtp(''); setSubmitted(false); setNotice(false); }, []));
 const reset = () => { setSubmitted(false); setNotice(false); };

 return <AppScreen>
 <AppButton title={t('common.back')} variant="outline" onPress={() => router.replace('/(auth)/login' as Href)} />
 <AppButton title={my ? 'English' : 'မြန်မာ'} variant="outline" onPress={() => setLanguage(my ? 'en' : 'my')} />
 <AppText variant="heading">DGCharge</AppText>
 <AppText variant="heading">{tr('OTP Verification Preview','OTP အတည်ပြုခြင်း နမူနာ')}</AppText>
 <AppText tone="secondary">{tr('Development preview. Use sample data only.','စမ်းသပ်ရန်သာ ဖြစ်ပါသည်။ အချက်အလက်အစစ် မထည့်ပါနှင့်။')}</AppText>
 <AppCard><AppInput label={tr('Sample 6-digit code','နမူနာ ဂဏန်း ၆ လုံး')} value={otp} onChangeText={v => {setOtp(v);reset();}} keyboardType="number-pad" maxLength={6} error={submitted && !validOtp(otp) ? tr('Enter six digits.','ဂဏန်း ၆ လုံး ထည့်ပါ။') : undefined} /><AppButton title={tr("Check Format","ပုံစံစစ်ဆေးရန်")} onPress={() => {setSubmitted(true);setNotice(validOtp(otp));}}  /><AppButton title={tr("Resend OTP (not connected)","OTP ပြန်ပို့ရန် (မချိတ်ဆက်ရသေးပါ)")} disabled />
 {notice && <AppText tone="secondary">{tr('Format valid. No server request was sent.','အချက်အလက်ပုံစံ မှန်ကန်ပါသည်။ Server သို့ မပို့ရသေးပါ။')}</AppText>}
 </AppCard><AppText>{tr('No code was sent. This does not verify or activate an account.','OTP မပို့ရသေးပါ။ အကောင့်အတည်ပြုခြင်း မဟုတ်ပါ။')}</AppText></AppScreen>;
}
