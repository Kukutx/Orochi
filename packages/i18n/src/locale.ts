import { loaders, type Locale } from './generated';

/** A language file: texts by area, in ICU MessageFormat. `meta` describes the language itself. */
export interface Messages {
  meta: {
    /** The name of the language in that language, for the language menus. */
    name: string;
    /** The locale whose number and date formats go with it when the device does not name a region. */
    formats: string;
  };
  [area: string]: Record<string, string>;
}

/** The languages there is a file for, in the order the menus show them. */
export const locales = Object.keys(loaders) as Locale[];

/** Shown while a language has no file of its own. */
export const FALLBACK_LOCALE: Locale = 'en';

interface Current {
  locale: Locale;
  formats: string;
  messages: Messages;
}

let current: Current | null = null;
let wanted: Locale | null = null;
const listeners = new Set<() => void>();

/**
 * The language in use, or null until the first one has loaded: an app draws nothing before that,
 * so nobody sees the wrong language for a moment.
 */
export function getLocale(): Locale | null {
  return current?.locale ?? null;
}

/** The locale for numbers and dates, with the region of the device where it speaks the same language (it-CH, en-GB). */
export function getFormatLocale(): string {
  return current?.formats ?? FALLBACK_LOCALE;
}

export function getMessages(): Messages | null {
  return current?.messages ?? null;
}

export function subscribeLocale(onChange: () => void) {
  listeners.add(onChange);
  return () => void listeners.delete(onChange);
}

/** Puts texts that are already loaded in use. Apps call `loadLocale`. */
export function applyMessages(locale: Locale, messages: Messages, deviceLanguages: readonly string[] = []) {
  wanted = locale;
  current = { locale, messages, formats: deviceLanguages.find((tag) => sameLanguage(tag, locale) && hasRegion(tag)) ?? messages.meta.formats };
  listeners.forEach((listener) => listener());
}

/**
 * Loads a language and switches to it. When a later call asks for another one meanwhile, the later one wins.
 * When its file does not arrive, the language in use stays: a sign-in or a change of workspace does not fail because of it.
 * It fails only while no language has loaded at all.
 */
export async function loadLocale(locale: Locale, deviceLanguages: readonly string[] = []) {
  wanted = locale;
  if (current?.locale === locale) {
    return;
  }

  let messages: Messages;
  try {
    messages = (await loaders[locale]().catch(loaders[locale])).default as unknown as Messages;
  } catch (error) {
    if (current) {
      return;
    }

    throw error;
  }

  if (wanted === locale) {
    applyMessages(locale, messages, deviceLanguages);
  }
}

/** The first language of the list there is a file for: `it-CH` finds `it`, `zh-TW` finds `zh-CN`. */
export function matchLocale(tags: readonly (string | null | undefined)[]): Locale | undefined {
  for (const tag of tags) {
    const found = tag && (locales.find((locale) => locale.toLowerCase() === tag.toLowerCase()) ?? locales.find((locale) => sameLanguage(tag, locale)));
    if (found) {
      return found;
    }
  }

  return undefined;
}

/** What a language calls itself, for the menus: these names are not translated. */
export { names as localeNames } from './generated';

/** `en` alone would mean the formats of the USA. */
function hasRegion(tag: string) {
  return tag.split('-').slice(1).some((part) => /^([a-z]{2}|\d{3})$/i.test(part));
}

function sameLanguage(a: string, b: string) {
  const language = (tag: string) => tag.replace(/-.*/, '').toLowerCase();
  return language(a) === language(b);
}
