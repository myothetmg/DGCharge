import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';

import { useColorScheme } from 'react-native';
import { loadTheme, saveTheme } from '../core/preferences';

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

  const [preference, updatePreference] =
    useState<ThemePreference>('system');

  const changed = useRef(false);
  const writes = useRef<Promise<void>>(
    Promise.resolve(),
  );

  useEffect(() => {
    let active = true;

    void loadTheme()
      .then(value => {
        if (active && !changed.current) {
          updatePreference(value);
        }
      })
      .catch(() => {
        // Keep the system theme.
      });

    return () => {
      active = false;
    };
  }, []);

  const setPreference = useCallback(
    (value: ThemePreference): void => {
      changed.current = true;
      updatePreference(value);

      writes.current = writes.current
        .then(() => saveTheme(value))
        .catch(() => {
          // Keep preference active in memory.
        });
    },
    [],
  );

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
    [mode, preference, setPreference],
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