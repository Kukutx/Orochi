import { useSyncExternalStore } from 'react';
import { getLocales } from 'expo-localization';
import { FALLBACK_LOCALE, getLocale, loadLocale, matchLocale, subscribeLocale } from '@ainative/i18n';
import { providePluralRules } from '@ainative/i18n/plural-rules';
import { storage } from './storage';

const REMEMBERED = 'ainative.locale';

providePluralRules();

function deviceLanguages() {
  return getLocales().map((locale) => locale.languageTag);
}

/**
 * The language to open in. Signed out it is the device's; signed in it is the one this member last used here, so the app
 * does not show another language for a moment while the session loads.
 */
export async function openInLocale(signedIn: boolean) {
  const remembered = signedIn ? await storage.getItemAsync(REMEMBERED).catch(() => null) : null;
  const languages = deviceLanguages();
  await loadLocale(matchLocale([remembered, ...languages]) ?? FALLBACK_LOCALE, languages);
}

/** Switches to the language of the session: the member's own, else the one of the workspace. */
export async function adoptLocale(language: string) {
  const locale = matchLocale([language]) ?? FALLBACK_LOCALE;
  await loadLocale(locale, deviceLanguages());
  // Without storage the app opens in the language of the device until the session has loaded.
  await storage.setItemAsync(REMEMBERED, locale).catch(() => undefined);
}

/** The language in use; null until the first one has loaded. */
export function useLocale() {
  return useSyncExternalStore(subscribeLocale, getLocale, getLocale);
}
