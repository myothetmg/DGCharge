import { brand, palette } from './tokens';

export type ThemeMode = 'light' | 'dark';

export interface ThemeColors {
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  onPrimary: string;
  background: string;
  surface: string;
  surfaceSecondary: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  disabled: string;
  disabledText: string;
}

export const lightColors: ThemeColors = {
  primary: brand.primaryDark,
  primaryPressed: brand.deep,
  primarySoft: brand.primaryLight,
  onPrimary: brand.onPrimary,
  background: palette.slate50,
  surface: palette.white,
  surfaceSecondary: palette.slate100,
  text: palette.slate900,
  textSecondary: palette.slate600,
  textMuted: palette.slate500,
  border: palette.slate200,
  success: '#15803D',
  warning: '#92400E',
  danger: '#B91C1C',
  info: '#1D4ED8',
  disabled: palette.slate200,
  disabledText: palette.slate600,
};

export const darkColors: ThemeColors = {
  primary: '#34D399',
  primaryPressed: '#6EE7B7',
  primarySoft: '#064E3B',
  onPrimary: '#022C22',
  background: palette.slate950,
  surface: palette.slate900,
  surfaceSecondary: palette.slate800,
  text: palette.slate50,
  textSecondary: palette.slate300,
  textMuted: palette.slate400,
  border: palette.slate700,
  success: '#86EFAC',
  warning: '#FCD34D',
  danger: '#FCA5A5',
  info: '#93C5FD',
  disabled: palette.slate800,
  disabledText: palette.slate400,
};

export const themes = {
  light: lightColors,
  dark: darkColors,
} as const;

export function resolveTheme(
  mode: ThemeMode
): ThemeColors {
  return themes[mode];
}