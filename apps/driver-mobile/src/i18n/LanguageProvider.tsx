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

import { en, type TranslationKey } from './en';
import { my } from './my';
import { loadLanguage, saveLanguage } from '../core/preferences';

export type Language = 'en' | 'my';

type Dictionary = Record<TranslationKey, string>;

const dictionaries: Record<Language, Dictionary> = {
  en,
  my,
};

interface LanguageContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext =
  createContext<LanguageContextValue | null>(null);

export function LanguageProvider({
  children,
}: PropsWithChildren) {
  const [language, updateLanguage] =
    useState<Language>('en');

  const changed = useRef(false);
  const writes = useRef<Promise<void>>(
    Promise.resolve(),
  );

  useEffect(() => {
    let active = true;

    void loadLanguage()
      .then(value => {
        if (active && !changed.current) {
          updateLanguage(value);
        }
      })
      .catch(() => {
        // Keep the default language.
      });

    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback(
    (value: Language): void => {
      changed.current = true;
      updateLanguage(value);

      writes.current = writes.current
        .then(() => saveLanguage(value))
        .catch(() => {
          // Keep preference active in memory.
        });
    },
    [],
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      t: (key) =>
        dictionaries[language][key] ?? en[key],
    }),
    [language, setLanguage],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const context = useContext(LanguageContext);

  if (!context) {
    throw new Error(
      'useLanguage requires LanguageProvider',
    );
  }

  return context;
}