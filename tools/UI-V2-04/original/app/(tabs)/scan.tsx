import React from 'react';
import { useLanguage } from '../../i18n';

import {
  AppScreen,
  AppText,
  AppCard,
  AppButton,
  EmptyState,
} from '../../ui';

export default function ScanScreen() {
  const { t } = useLanguage();
  return (
    <AppScreen edges={['top', 'left', 'right']}>
      <AppText variant="heading">{t('scan.title')}</AppText>

      <AppCard>
        <EmptyState
          title={t('scan.pending')}
          message={t('scan.description')}
        />
      </AppCard>

      <AppButton
        title={t('scan.open')}
        disabled
      />
    </AppScreen>
  );
}
