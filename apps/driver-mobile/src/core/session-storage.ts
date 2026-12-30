import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const REFRESH_TOKEN_KEY =
  'dgcharge.driver.refresh-token.v1';

let accessToken: string | null = null;
let webRefreshToken: string | null = null;

function validateToken(value: string): void {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    /[\s\u0000-\u001F\u007F]/.test(value)
  ) {
    throw new Error('Invalid session token.');
  }
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(
  value: string | null,
): void {
  if (value !== null) {
    validateToken(value);
  }

  accessToken = value;
}

async function requireSecureStorage(): Promise<void> {
  if (!(await SecureStore.isAvailableAsync())) {
    throw new Error('Secure storage unavailable.');
  }
}

export async function saveRefreshToken(
  value: string,
): Promise<void> {
  validateToken(value);

  if (Platform.OS === 'web') {
    webRefreshToken = value;
    return;
  }

  await requireSecureStorage();

  await SecureStore.setItemAsync(
    REFRESH_TOKEN_KEY,
    value,
    {
      keychainAccessible:
        SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    },
  );
}

export async function getRefreshToken():
  Promise<string | null> {
  if (Platform.OS === 'web') {
    return webRefreshToken;
  }

  await requireSecureStorage();

  return SecureStore.getItemAsync(
    REFRESH_TOKEN_KEY,
  );
}

export async function clearSession(): Promise<void> {
  accessToken = null;
  webRefreshToken = null;

  if (Platform.OS !== 'web') {
    await requireSecureStorage();

    await SecureStore.deleteItemAsync(
      REFRESH_TOKEN_KEY,
    );
  }
}