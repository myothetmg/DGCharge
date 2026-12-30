import AsyncStorage from
  '@react-native-async-storage/async-storage';

export type StoredLanguage = 'en' | 'my';

export type StoredTheme =
  | 'system'
  | 'light'
  | 'dark';

const keys = {
  language: 'dgcharge.driver.language.v1',
  theme: 'dgcharge.driver.theme.v1',
} as const;

export async function loadLanguage():
  Promise<StoredLanguage> {
  const value = await AsyncStorage.getItem(
    keys.language,
  );

  return value === 'my' ? 'my' : 'en';
}

export async function saveLanguage(
  value: StoredLanguage,
): Promise<void> {
  await AsyncStorage.setItem(
    keys.language,
    value,
  );
}

export async function loadTheme():
  Promise<StoredTheme> {
  const value = await AsyncStorage.getItem(
    keys.theme,
  );

  return value === 'light' || value === 'dark'
    ? value
    : 'system';
}

export async function saveTheme(
  value: StoredTheme,
): Promise<void> {
  await AsyncStorage.setItem(
    keys.theme,
    value,
  );
}