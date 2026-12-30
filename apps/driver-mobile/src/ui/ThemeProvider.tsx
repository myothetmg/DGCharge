import React, {
  createContext,
  useContext,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';

import { useColorScheme } from 'react-native';

import {
  resolveTheme,
  type ThemeColors,
  type ThemeMode,
} from '../design-system';

export type ThemePreference =
  | 'system'
  | 'light'
  | 'dark';

interface ThemeContextValue {
  mode: ThemeMode;
  preference: ThemePreference;
  colors: ThemeColors;
  setPreference: (value: ThemePreference) => void;
}

const ThemeContext =
  createContext<ThemeContextValue | null>(null);

export function ThemeProvider({
  children,
}: PropsWithChildren) {
  const systemMode = useColorScheme();

  const [preference, setPreference] =
    useState<ThemePreference>('system');

  const mode: ThemeMode =
    preference === 'system'
      ? systemMode === 'dark' ? 'dark' : 'light'
      : preference;

  const value = useMemo(
    () => ({
      mode,
      preference,
      colors: resolveTheme(mode),
      setPreference,
    }),
    [mode, preference],
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useAppTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error(
      'useAppTheme requires ThemeProvider',
    );
  }

  return context;
}