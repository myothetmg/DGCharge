import React from 'react';

import {
  ActivityIndicator,
  View,
} from 'react-native';

import { spacing } from '../design-system';

import { AppText } from './AppText';
import { AppButton } from './AppButton';
import { useAppTheme } from './ThemeProvider';

export function LoadingState({
  message = 'Loading...',
}: {
  message?: string;
}) {
  const { colors } = useAppTheme();

  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        padding: spacing.xxxl,
        alignItems: 'center',
        gap: spacing.md,
      }}
    >
      <ActivityIndicator
        size="large"
        color={colors.primary}
      />

      <AppText tone="muted">{message}</AppText>
    </View>
  );
}

export function EmptyState({
  title,
  message,
}: {
  title: string;
  message?: string;
}) {
  return (
    <View
      style={{
        padding: spacing.xxxl,
        alignItems: 'center',
        gap: spacing.sm,
      }}
    >
      <AppText
        variant="subtitle"
        style={{ textAlign: 'center' }}
      >
        {title}
      </AppText>

      {message ? (
        <AppText
          tone="muted"
          style={{ textAlign: 'center' }}
        >
          {message}
        </AppText>
      ) : null}
    </View>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  retryLabel = 'Try Again',
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        padding: spacing.xxl,
        gap: spacing.md,
      }}
    >
      <AppText variant="subtitle" tone="danger">
        {title}
      </AppText>

      {message ? (
        <AppText tone="secondary">
          {message}
        </AppText>
      ) : null}

      {onRetry ? (
        <AppButton
          title={retryLabel}
          variant="outline"
          onPress={onRetry}
        />
      ) : null}
    </View>
  );
}