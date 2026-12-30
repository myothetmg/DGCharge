import React from 'react';
import { useLanguage } from '../../i18n';

import {
  AppScreen,
  AppText,
  AppCard,
  EmptyState,
} from '../../ui';

export default function ActivityScreen() {
  const { t } = useLanguage();
  return (
    <AppScreen edges={['top', 'left', 'right']}>
      <AppText variant="heading">{t('activity.title')}</AppText>

      <AppText tone="secondary">{t('activity.subtitle')}</AppText>

      <AppCard>
        <EmptyState
          title={t('activity.pending')}
          message={t('activity.description')}
        />
      </AppCard>
    </AppScreen>
  );
}
