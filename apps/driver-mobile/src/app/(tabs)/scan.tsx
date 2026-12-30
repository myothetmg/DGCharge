import {SessionHeader} from '../../ui/SessionHeader';
import React from 'react';
import {View} from 'react-native';
import {useAppTheme} from '../../ui';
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
  const {colors}=useAppTheme();
  return (
    <AppScreen header={<SessionHeader/>} edges={['top', 'left', 'right']}>
      <AppText variant="heading">{t('scan.title')}</AppText>

      <AppCard style={{padding:20,borderRadius:20}}>
        <View style={{alignSelf:'center',width:72,height:72,borderRadius:20,backgroundColor:colors.primarySoft,alignItems:'center',justifyContent:'center'}}>
          <AppText variant="display" style={{color:colors.primary}}>▣</AppText>
        </View>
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
