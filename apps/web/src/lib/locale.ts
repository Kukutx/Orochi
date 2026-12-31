import { FALLBACK_LOCALE, loadLocale, matchLocale, type Locale } from '@ainative/i18n';

const REMEMBERED = 'ainative.locale';

/** Shown when no file with texts could be loaded, so it cannot come from one. */
export const NO_LANGUAGE = { text: 'The page could not be loaded. Check your connection.', retry: 'Try again' };

function read(): string | null {
  try {
    return window.localStorage.getItem(REMEMBERED);
  } catch {
    return null;
  }
}

function remember(locale: Locale) {
  try {
    window.localStorage.setItem(REMEMBERED, locale);
  } catch {
    // Without storage the workbench opens in the language of the browser until the session has loaded.
  }
}

/**
 * The language to open in. Signed out it is the browser's; signed in it is the one this member last used here, so the
 * workbench does not show another language for a moment while the session loads.
 */
export function openInLocale(signedIn: boolean) {
  return loadLocale(matchLocale([signedIn ? read() : null, ...navigator.languages]) ?? FALLBACK_LOCALE, navigator.languages);
}

/** Switches to the language of the session: the member's own, else the one of the workspace. */
export function adoptLocale(language: string) {
  const locale = matchLocale([language]) ?? FALLBACK_LOCALE;
  remember(locale);
  return loadLocale(locale, navigator.languages);
}
