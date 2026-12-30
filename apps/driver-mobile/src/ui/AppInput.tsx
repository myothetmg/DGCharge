import React, { useState } from 'react';

import {
  View,
  TextInput,
  Pressable,
  type TextInputProps,
} from 'react-native';

import {
  layout,
  radius,
  spacing,
} from '../design-system';

import { AppText } from './AppText';
import { useAppTheme } from './ThemeProvider';

interface AppInputProps extends TextInputProps {
  prefix?: string;
  label?: string;
  error?: string;
  helperText?: string;
  password?: boolean;
  showPasswordLabel?: string;
  hidePasswordLabel?: string;
}

export function AppInput({
  prefix,
  label,
  error,
  helperText,
  password = false,
  showPasswordLabel = 'Show',
  hidePasswordLabel = 'Hide',
  secureTextEntry,
  style,
  ...props
}: AppInputProps) {
  const { colors } = useAppTheme();

  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);

  const borderColor = error
    ? colors.danger
    : focused
      ? colors.primary
      : colors.border;

  return (
    <View style={{ gap: spacing.sm }}>
      {label ? (
        <AppText variant="small">{label}</AppText>
      ) : null}

      <View
        style={{
          minHeight: layout.inputHeight,
          borderWidth: 1,
          borderColor,
          borderRadius: radius.md,
          backgroundColor: colors.surface,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        {prefix ? <AppText style={{paddingHorizontal: spacing.md, borderRightWidth: 1, borderColor: colors.border}}>{prefix}</AppText> : null}
        <TextInput
          {...props}
          accessibilityLabel={
            props.accessibilityLabel ?? label
          }
          placeholderTextColor={colors.textMuted}
          secureTextEntry={
            password ? !visible : secureTextEntry
          }
          autoCapitalize={
            password ? 'none' : props.autoCapitalize
          }
          autoCorrect={
            password ? false : props.autoCorrect
          }
          onFocus={(event) => {
            setFocused(true);
            props.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            props.onBlur?.(event);
          }}
          style={[
            {
              flex: 1,
              minHeight: layout.inputHeight,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              fontSize: 15,
              color: colors.text,
            },
            style,
          ]}
        />

        {password ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              visible
                ? hidePasswordLabel
                : showPasswordLabel
            }
            onPress={() => setVisible(!visible)}
            style={{
              minHeight: layout.minTouchTarget,
              minWidth: layout.minTouchTarget,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: spacing.md,
            }}
          >
            <AppText variant="small">
              {visible
                ? hidePasswordLabel
                : showPasswordLabel}
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <AppText
          variant="caption"
          tone="danger"
          accessibilityLiveRegion="polite"
        >
          {error}
        </AppText>
      ) : helperText ? (
        <AppText variant="caption" tone="muted">
          {helperText}
        </AppText>
      ) : null}
    </View>
  );
}
