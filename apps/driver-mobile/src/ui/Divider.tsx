import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useAppTheme } from './ThemeProvider';

export function Divider() {
  const { colors } = useAppTheme();

  return (
    <View
      style={{
        height: StyleSheet.hairlineWidth,
        backgroundColor: colors.border,
      }}
    />
  );
}