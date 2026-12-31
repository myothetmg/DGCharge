import React from 'react';
import { useLanguage } from '../../i18n';
import { Tabs } from 'expo-router';
import { Text, View, type ColorValue } from 'react-native';

import { useAppTheme } from '../../ui';

type IconProps = {
  color: ColorValue;
  symbol: string;
};

function TabIcon({ color, symbol }: IconProps) {
  return (
    <Text
      accessible={false}
      style={{
        color,
        fontSize: 23,
        fontWeight: '600',
      }}
    >
      {symbol}
    </Text>
  );
}

export default function TabsLayout() {
  const { colors } = useAppTheme();
  const { t } = useLanguage();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarLabelPosition: 'below-icon',
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          paddingTop: 4,
          minHeight: 64,
          maxWidth: 600,
          width: '100%',
          alignSelf: 'center',
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '500',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tab.home'),
          tabBarIcon: ({ color }) => (
            <TabIcon color={color ?? colors.textMuted} symbol={'\u2302'} />
          ),
        }}
      />

      <Tabs.Screen
        name="stations"
        options={{
          title: t('tab.stations'),
          tabBarIcon: ({ color }) => (
            <TabIcon color={color ?? colors.textMuted} symbol={'\u25CE'} />
          ),
        }}
      />

      <Tabs.Screen
        name="scan"
        options={{
          title: t('tab.scan'),
          tabBarIcon: ({ color }) => (
            <View style={{width:34,height:34,borderRadius:17,backgroundColor:colors.primary,alignItems:'center',justifyContent:'center'}}><TabIcon color={colors.onPrimary} symbol={'\u25A3'} /></View>
          ),
        }}
      />

      <Tabs.Screen
        name="activity"
        options={{
          title: t('tab.activity'),
          tabBarIcon: ({ color }) => (
            <TabIcon color={color ?? colors.textMuted} symbol={'\u25F7'} />
          ),
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          title: t('tab.profile'),
          tabBarIcon: ({ color }) => (
            <TabIcon color={color ?? colors.textMuted} symbol={'\u25CB'} />
          ),
        }}
      />
    </Tabs>
  );
}
