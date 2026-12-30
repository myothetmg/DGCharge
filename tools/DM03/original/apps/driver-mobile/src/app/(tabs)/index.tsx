import React from 'react';
import { useLanguage } from '../../i18n';
import { View } from 'react-native';
import { useRouter } from 'expo-router';

import {
  AppScreen,
  AppText,
  AppCard,
  AppButton,
  EmptyState,
} from '../../ui';

import {
  brand,
  spacing,
} from '../../design-system';

export default function HomeScreen() {
  const { t } = useLanguage();
  const router = useRouter();

  return (
    <AppScreen edges={['top', 'left', 'right']}>
      <View style={{ gap: spacing.xs }}>
        <AppText variant="heading">
          DG
          <AppText
            variant="heading"
            style={{ color: brand.primary }}
          >
            Charge
          </AppText>
        </AppText>

        <AppText tone="muted">{t('home.welcome')}</AppText>
      </View>

      <AppText variant="title">{t('home.ready')}</AppText>

      <AppCard
        style={{
          backgroundColor: brand.deep,
          borderColor: brand.deep,
        }}
      >
        <AppText style={{ color: '#D1FAE5' }}>{t('home.balance')}</AppText>

        <AppText
          variant="display"
          style={{ color: '#FFFFFF' }}
        >
          {'\u2014 MMK'}
        </AppText>

        <AppText
          variant="caption"
          style={{ color: '#D1FAE5' }}
        >{t('home.walletPending')}</AppText>
      </AppCard>

      <AppButton
        title={t('home.scan')}
        onPress={() => router.navigate('/scan')}
      />

      <AppButton
        title={t('home.findStations')}
        variant="outline"
        onPress={() => router.navigate('/stations')}
      />

      <AppText variant="subtitle">{t('home.nearby')}</AppText>

      <AppCard>
        <EmptyState
          title={t('home.noStations')}
          message={t('home.stationPending')}
        />
      </AppCard>

      <AppText variant="caption" tone="muted">{t('home.preview')}</AppText>
    </AppScreen>
  );
}
