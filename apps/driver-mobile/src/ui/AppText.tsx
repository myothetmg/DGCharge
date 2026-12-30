import React from 'react';

import {
  Text,
  type TextProps,
} from 'react-native';

import { typography } from '../design-system';
import { useAppTheme } from './ThemeProvider';

type Variant =
  | 'caption'
  | 'small'
  | 'body'
  | 'subtitle'
  | 'title'
  | 'heading'
  | 'display';

type Tone =
  | 'default'
  | 'secondary'
  | 'muted'
  | 'success'
  | 'danger'
  | 'warning';

interface AppTextProps extends TextProps {
  variant?: Variant;
  tone?: Tone;
}

export function AppText({
  variant = 'body',
  tone = 'default',
  style,
  ...props
}: AppTextProps) {
  const { colors } = useAppTheme();

  const tones = {
    default: colors.text,
    secondary: colors.textSecondary,
    muted: colors.textMuted,
    success: colors.success,
    danger: colors.danger,
    warning: colors.warning,
  };

  const bold =
    variant === 'title' ||
    variant === 'heading' ||
    variant === 'display';

  return (
    <Text
      {...props}
      style={[
        {
          color: tones[tone],
          fontSize: typography.size[variant],
          fontWeight: bold ? '700' : '400',
          lineHeight: Math.ceil(
            typography.size[variant] * 1.45,
          ),
        },
        style,
      ]}
    />
  );
}