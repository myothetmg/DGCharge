import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useRouter, type Href } from 'expo-router';

import {
  AppScreen,
  AppText,
  AppButton,
  useAppTheme,
} from '../../ui';

import { useLanguage } from '../../i18n';
import { spacing, radius } from '../../design-system';

export default function WelcomeScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { language, setLanguage } = useLanguage();
  const my = language === 'my';

  return (
    <AppScreen contentStyle={styles.screen}>
      <View style={styles.toolbar}>
        <AppButton
          title={my ? 'English' : 'မြန်မာ'}
          variant="outline"
          onPress={() => setLanguage(my ? 'en' : 'my')}
        />
      </View>

      <View style={styles.hero}>
        <View
          style={[
            styles.logo,
            { backgroundColor: colors.primarySoft },
          ]}
        >
          <AppText
            variant="display"
            style={{
              color: colors.primary,
              fontSize: 64,
              lineHeight: 88,
            }}
          >
            {'\u26A1'}
          </AppText>
        </View>

        <AppText variant="display">
          DG
          <AppText
            variant="display"
            style={{ color: colors.primary }}
          >
            Charge
          </AppText>
        </AppText>

        <AppText
          variant="subtitle"
          style={{
            color: colors.primary,
            textAlign: 'center',
          }}
        >
          {my
            ? 'လွယ်ကူသော EV အားသွင်းစနစ်'
            : 'EV Charging Made Simple'}
        </AppText>
      </View>

      <AppText
        variant="heading"
        style={styles.center}
      >
        {my
          ? 'DGCharge မှ ကြိုဆိုပါတယ်'
          : 'Welcome to DGCharge'}
      </AppText>

      <AppText
        tone="secondary"
        style={styles.center}
      >
        {my
          ? 'အားသွင်းစခန်းများ ရှာဖွေပြီး အားသွင်းမှုများကို လွယ်ကူစွာ စီမံပါ။'
          : 'Find charging stations, manage your wallet and charge with confidence.'}
      </AppText>

      <AppButton
        title={my ? 'အကောင့်ဝင်ရန်' : 'Sign In'}
        onPress={() =>
          router.push('/(auth)/login' as Href)
        }
      />

      <AppButton
        title={my
          ? 'အကောင့်အသစ်ဖွင့်ရန်'
          : 'Create Account'}
        variant="outline"
        onPress={() =>
          router.push('/(auth)/register' as Href)
        }
      />

      <AppText
        variant="caption"
        tone="muted"
        style={styles.center}
      >
        {my
          ? 'Fleet Driver များသည် ကုမ္ပဏီမှ ပေးထားသော အကောင့်ကို အသုံးပြုပါ။'
          : 'Fleet drivers can use their company-provided account.'}
      </AppText>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  screen: {
    justifyContent: 'center',
    gap: spacing.xl,
  },
  toolbar: {
    alignItems: 'flex-end',
  },
  hero: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xxl,
  },
  logo: {
    width: 144,
    height: 144,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    textAlign: 'center',
  },
});
