import type { LanguagePreference } from '../types';
import { en } from './en';
import { hr } from './hr';

export type Language = typeof en;

/** By language code. To add a language, write its file and add it here. */
export const LANGUAGES = { en, hr };

/** English for every device language that the app doesn't have. */
export function chooseLanguage(preference: LanguagePreference, device: string | null): Language {
  const code = preference === 'system' ? device : preference;
  const languages: Record<string, Language | undefined> = LANGUAGES;
  return languages[code ?? ''] ?? en;
}

/** The text for a code from the server. A newer server can send one that this app doesn't know. */
export function errorText(code: string, language: Language): string {
  const texts: Record<string, string | undefined> = language.serverErrors;
  return texts[code] ?? language.unknownError;
}
