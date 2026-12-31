import { Platform } from 'react-native';

const configuredUrl =
  process.env.EXPO_PUBLIC_API_BASE_URL?.trim();

const developmentUrl =
  Platform.OS === 'android'
    ? 'http://10.0.2.2:3000/api/v1'
    : 'http://127.0.0.1:3000/api/v1';

export function getApiBaseUrl(): string {
  const hostedWebUrl = Platform.OS === 'web' && !__DEV__ && typeof window !== 'undefined'
    ? new URL('/api/v1', window.location.origin).href
    : '';
  const value =
    configuredUrl ||
    hostedWebUrl ||
    (__DEV__ ? developmentUrl : '');

  if (!value) {
    throw new Error('API base URL is not configured.');
  }

  const url = new URL(value);

  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error('Invalid API base URL.');
  }

  if (
    url.protocol !== 'https:' &&
    !(__DEV__ && url.protocol === 'http:')
  ) {
    throw new Error('HTTPS is required.');
  }

  if (
    url.pathname.replace(/\/+$/, '') !== '/api/v1'
  ) {
    throw new Error('Invalid API base path.');
  }

  return url.toString().replace(/\/+$/, '');
}

export const apiConfig = {
  timeoutMs: 15000,
} as const;
