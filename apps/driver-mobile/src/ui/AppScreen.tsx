import React, {
  type PropsWithChildren,
} from 'react';

import {
  ScrollView,
  View,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import {
  SafeAreaView,
  type Edge,
} from 'react-native-safe-area-context';

import { layout, spacing } from '../design-system';
import { useAppTheme } from './ThemeProvider';

interface AppScreenProps extends PropsWithChildren {
  scroll?: boolean;
  header?: React.ReactNode;
  refreshControl?: ScrollViewProps['refreshControl'];
  padded?: boolean;
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
}

export function AppScreen({
  children,
  header,
  scroll = true,
  refreshControl,
  padded = true,
  edges = ['top', 'left', 'right', 'bottom'],
  contentStyle,
}: AppScreenProps) {
  const { colors } = useAppTheme();

  const content = {
    flexGrow: 1,
    width: '100%' as const,
    maxWidth: layout.contentMaxWidth,
    alignSelf: 'center' as const,
    padding: padded ? layout.screenPadding : 0,
    gap: spacing.lg,
  };

  return (
    <SafeAreaView
      edges={edges}
      style={{
        flex: 1,
        backgroundColor: colors.background,
      }}
    >
      {header}
      {scroll ? (
        <ScrollView
          refreshControl={refreshControl}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            content,
            contentStyle,
          ]}
        >
          {children}
        </ScrollView>
      ) : (
        <View
          style={[
            content,
            { flex: 1 },
            contentStyle,
          ]}
        >
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}
