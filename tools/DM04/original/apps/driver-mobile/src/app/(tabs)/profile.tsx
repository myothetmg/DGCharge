import React from 'react';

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
          {t('profile.authPending')}
        </AppText>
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
    </AppScreen>
  );
}
