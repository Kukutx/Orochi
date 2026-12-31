import assert from 'node:assert/strict';
import { test } from 'node:test';
import { locales } from './locale';
import { pluralForm, providePluralRules } from './plural-rules';

test('the forms are those the browsers use, in every language there is a file for and in some with more forms', () => {
  for (const locale of [...locales, 'it-CH', 'fr', 'pl', 'ru', 'ar']) {
    const known = new Intl.PluralRules(locale);
    for (const n of [0, 1, 2, 3, 5, 11, 21, 22, 100, 101, 1.5, 1_000_000]) {
      assert.equal(pluralForm(locale, n), known.select(n), `${locale} ${n}`);
    }
  }
});

test('an engine that has the rules keeps its own', () => {
  const own = class {};
  const complete: { PluralRules?: unknown } = { PluralRules: own };
  providePluralRules(complete);
  assert.equal(complete.PluralRules, own);

  const bare: { PluralRules?: new (locale: string) => { select: (n: number) => string } } = {};
  providePluralRules(bare);
  assert.equal(new bare.PluralRules!('it-IT').select(1), 'one');
});
