import React from 'react';
import { View, Text } from 'react-native';

import {
  getStatusStyle,
  radius,
  spacing,
} from '../design-system';

import { useAppTheme } from './ThemeProvider';

interface StatusBadgeProps {
  status: unknown;
  label?: string;
}

export function StatusBadge({
  status,
  label,
}: StatusBadgeProps) {
  const { mode } = useAppTheme();
  const style = getStatusStyle(status, mode);
  const displayLabel = label ?? style.label;

  return (
    <View
      accessible
      accessibilityLabel={displayLabel}
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs,
        borderRadius: radius.full,
        backgroundColor: style.background,
      }}
    >
      <View
        style={{
          width: 7,
          height: 7,
          borderRadius: 4,
          backgroundColor: style.foreground,
        }}
      />

      <Text
        style={{
          color: style.foreground,
          fontSize: 12,
          fontWeight: '600',
        }}
      >
        {displayLabel}
      </Text>
    </View>
  );
}