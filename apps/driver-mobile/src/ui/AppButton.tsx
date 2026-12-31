import React from 'react';

import {
  ActivityIndicator,
  Pressable,
  Text,
  type PressableProps,
} from 'react-native';

import {
  layout,
  radius,
  spacing,
} from '../design-system';

import { useAppTheme } from './ThemeProvider';

type Variant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'danger';

interface AppButtonProps
  extends Omit<PressableProps, 'children'> {
  title: string;
  variant?: Variant;
  loading?: boolean;
}

export function AppButton({
  title,
  variant = 'primary',
  loading = false,
  disabled = false,
  style,
  ...props
}: AppButtonProps) {
  const { colors } = useAppTheme();
  const blocked = disabled || loading;

  const variants = {
    primary: {
      backgroundColor: colors.primary,
      color: colors.onPrimary,
      borderColor: colors.primary,
    },
    secondary: {
      backgroundColor: colors.surfaceSecondary,
      color: colors.text,
      borderColor: colors.border,
    },
    outline: {
      backgroundColor: 'transparent',
      color: colors.primary,
      borderColor: colors.primary,
    },
    danger: {
      backgroundColor: '#B91C1C',
      color: '#FFFFFF',
      borderColor: '#B91C1C',
    },
  };

  const selected = variants[variant];

  return (
    <Pressable
      {...props}
      accessibilityRole="button"
      accessibilityLabel={
        props.accessibilityLabel ?? title
      }
      accessibilityState={{
        disabled: blocked,
        busy: loading,
      }}
      disabled={blocked}
      style={(state) => [
        {
          minHeight: layout.buttonHeight,
          borderRadius: radius.md,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
          borderWidth: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: blocked
            ? colors.disabled
            : selected.backgroundColor,
          borderColor: blocked
            ? colors.border
            : selected.borderColor,
          opacity: state.pressed ? 0.85 : 1,
        },
        typeof style === 'function'
          ? style(state)
          : style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          color={colors.disabledText}
        />
      ) : (
        <Text
          style={{
            color: blocked
              ? colors.disabledText
              : selected.color,
            fontSize: 15,
            fontWeight: '600',
            textAlign: 'center',
          }}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}