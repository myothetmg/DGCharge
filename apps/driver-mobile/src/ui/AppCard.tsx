import React from 'react';

import {
  View,
  type ViewProps,
} from 'react-native';

import { radius, spacing } from '../design-system';
import { useAppTheme } from './ThemeProvider';

export function AppCard({
  children,
  style,
  ...props
}: ViewProps) {
  const { colors } = useAppTheme();

  return (
    <View
      {...props}
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.border,
          padding: spacing.lg,
          gap: spacing.md,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}