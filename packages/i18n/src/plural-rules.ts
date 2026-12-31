import * as cardinals from 'make-plural/cardinals';

const rules = cardinals as unknown as Record<string, ((n: number) => string) | undefined>;

/** The plural form a language uses for a number, from the rules of CLDR: `one` for "1 file", `other` for "2 files". */
export function pluralForm(locale: string, n: number) {
  const [language = '', region] = locale.split('-');
  return (rules[`${language}_${region}`] ?? rules[language])?.(n) ?? 'other';
}

/**
 * Hermes, the engine of the mobile apps, may come without Intl.PluralRules, and texts with a plural fail without it.
 * This holds the part of it that the texts use.
 */
export function providePluralRules(intl: { PluralRules?: unknown } = Intl) {
  intl.PluralRules ??= class {
    private readonly locale: string;

    constructor(locales?: string | string[]) {
      this.locale = (Array.isArray(locales) ? locales[0] : locales) ?? 'en';
    }

    select(n: number) {
      return pluralForm(this.locale, n);
    }
  };
}
