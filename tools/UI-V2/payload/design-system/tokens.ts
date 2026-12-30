export const brand = {
  primary: '#00852B',
  primaryDark: '#007A29',
  primaryLight: '#D1FAE5',
  deep: '#005B25',
  accent: '#10B981',
  secondary: '#334155',
  onPrimary: '#FFFFFF',
} as const;

export const palette = {
  white: '#FFFFFF',
  slate50: '#F7F8F7',
  slate100: '#F1F5F9',
  slate200: '#E2E8F0',
  slate300: '#CBD5E1',
  slate400: '#94A3B8',
  slate500: '#64748B',
  slate600: '#475569',
  slate700: '#334155',
  slate800: '#1E293B',
  slate900: '#151515',
  slate950: '#020617',
  green: '#16A34A',
  blue: '#2563EB',
  purple: '#7C3AED',
  amber: '#D97706',
  red: '#DC2626',
} as const;

export const spacing = {
  none: 0,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  section: 40,
} as const;

export const radius = {
  none: 0,
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  xxl: 28,
  full: 999,
} as const;

export const typography = {
  size: {
    caption: 12,
    small: 13,
    body: 15,
    bodyLarge: 16,
    subtitle: 18,
    title: 22,
    heading: 28,
    display: 36,
  },
  weight: {
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },
  lineHeight: {
    caption: 18,
    body: 24,
    title: 30,
    heading: 38,
    display: 46,
  },
} as const;

export const layout = {
  screenPadding: 16,
  minTouchTarget: 48,
  buttonHeight: 52,
  inputHeight: 52,
  contentMaxWidth: 600,
} as const;

export const motion = {
  fast: 120,
  normal: 200,
  slow: 300,
} as const;
