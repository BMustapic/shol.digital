import { useLocales } from 'expo-localization';
import { createContext, use, useEffect, type ReactNode } from 'react';

import { chooseLanguage, type Language } from '@/lib/languages';
import { en } from '@/lib/languages/en';

import { useStore } from './store';

const LanguageContext = createContext<Language>(en);

/** Follows the device unless a language was chosen in Settings. */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const { settings } = useStore();
  const [device] = useLocales();
  const language = chooseLanguage(settings.language, device.languageCode);

  useEffect(() => {
    // Screen readers use it to pronounce the words.
    document.documentElement.lang = language.locale;
  }, [language]);

  return <LanguageContext value={language}>{children}</LanguageContext>;
}

export function useLanguage(): Language {
  return use(LanguageContext);
}
