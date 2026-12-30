import type { ThemeMode } from './theme';

export type DisplayStatus =
  | 'available'
  | 'charging'
  | 'reserved'
  | 'preparing'
  | 'finishing'
  | 'suspended'
  | 'occupied'
  | 'faulted'
  | 'offline'
  | 'unavailable'
  | 'unknown';

export interface StatusStyle {
  label: string;
  foreground: string;
  background: string;
}

const light: Record<DisplayStatus, StatusStyle> = {
  available: {
    label: 'Available',
    foreground: '#15803D',
    background: '#DCFCE7',
  },
  charging: {
    label: 'Charging',
    foreground: '#1D4ED8',
    background: '#DBEAFE',
  },
  reserved: {
    label: 'Reserved',
    foreground: '#6D28D9',
    background: '#EDE9FE',
  },
  preparing: {
    label: 'Preparing',
    foreground: '#92400E',
    background: '#FEF3C7',
  },
  finishing: {
    label: 'Finishing',
    foreground: '#0E7490',
    background: '#CFFAFE',
  },
  suspended: {
    label: 'Suspended',
    foreground: '#92400E',
    background: '#FEF3C7',
  },
  occupied: {
    label: 'Occupied',
    foreground: '#9A3412',
    background: '#FFEDD5',
  },
  faulted: {
    label: 'Faulted',
    foreground: '#B91C1C',
    background: '#FEE2E2',
  },
  offline: {
    label: 'Offline',
    foreground: '#475569',
    background: '#E2E8F0',
  },
  unavailable: {
    label: 'Unavailable',
    foreground: '#475569',
    background: '#E2E8F0',
  },
  unknown: {
    label: 'Unknown',
    foreground: '#475569',
    background: '#F1F5F9',
  },
};

const dark: Record<DisplayStatus, StatusStyle> = {
  available: {
    label: 'Available',
    foreground: '#86EFAC',
    background: '#14532D',
  },
  charging: {
    label: 'Charging',
    foreground: '#93C5FD',
    background: '#1E3A8A',
  },
  reserved: {
    label: 'Reserved',
    foreground: '#C4B5FD',
    background: '#4C1D95',
  },
  preparing: {
    label: 'Preparing',
    foreground: '#FCD34D',
    background: '#78350F',
  },
  finishing: {
    label: 'Finishing',
    foreground: '#67E8F9',
    background: '#164E63',
  },
  suspended: {
    label: 'Suspended',
    foreground: '#FCD34D',
    background: '#78350F',
  },
  occupied: {
    label: 'Occupied',
    foreground: '#FDBA74',
    background: '#7C2D12',
  },
  faulted: {
    label: 'Faulted',
    foreground: '#FCA5A5',
    background: '#7F1D1D',
  },
  offline: {
    label: 'Offline',
    foreground: '#CBD5E1',
    background: '#334155',
  },
  unavailable: {
    label: 'Unavailable',
    foreground: '#CBD5E1',
    background: '#334155',
  },
  unknown: {
    label: 'Unknown',
    foreground: '#CBD5E1',
    background: '#1E293B',
  },
};

export function normalizeDisplayStatus(
  value: unknown
): DisplayStatus {
  if (typeof value !== 'string') {
    return 'unknown';
  }

  const status = value.trim().toLowerCase();

  if (
    status === 'suspendedev' ||
    status === 'suspendedevse'
  ) {
    return 'suspended';
  }

  if (
    Object.prototype.hasOwnProperty.call(light, status)
  ) {
    return status as DisplayStatus;
  }

  return 'unknown';
}

export function getStatusStyle(
  value: unknown,
  mode: ThemeMode = 'light'
): StatusStyle {
  const status = normalizeDisplayStatus(value);
  return mode === 'dark' ? dark[status] : light[status];
}