import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { MessageKey } from './generated';
import { formatDay, formatNumber } from './format';
import { applyMessages, matchLocale, type Messages } from './locale';
import { rich, t } from './translate';

const texts = (area: Record<string, string>, formats = 'en-GB'): Messages => ({ meta: { name: 'Test', formats }, test: area }) as Messages;
const key = (name: string) => `test.${name}` as MessageKey;
const say = t as (key: MessageKey, params?: Record<string, string | number>) => string;

test('a text is formatted by the rules of its language and follows a change of language', () => {
  applyMessages('en', texts({ files: '{count, plural, one {# file} other {# files}}' }));
  assert.equal(say(key('files'), { count: 1 }), '1 file');
  assert.equal(say(key('files'), { count: 1200 }), '1,200 files');
  applyMessages('it', texts({ files: '{count, plural, one {# file} many {# di file} other {# file}}' }, 'it-IT'));
  assert.equal(say(key('files'), { count: 12000 }), '12.000 file');
});

test('a key without a text shows itself instead of breaking the page', () => {
  applyMessages('en', texts({}));
  assert.equal(say(key('missing')), 'test.missing');
});

test('elements stand where the language puts them', () => {
  const draw = rich as unknown as (key: MessageKey, elements: Record<string, (children: unknown[]) => unknown>, params?: Record<string, string>) => unknown[];
  applyMessages('en', texts({ terms: 'Read <link>the {what}</link> first' }));
  assert.deepEqual(draw(key('terms'), { link: (children) => ({ a: children.join('') }) }, { what: 'rules' }), ['Read ', { a: 'the rules' }, ' first']);
});

test('numbers and dates take the region of the device when it speaks the language', () => {
  const day = new Date(2026, 2, 4);
  applyMessages('it', texts({}, 'it-IT'), ['en-US', 'it-CH']);
  assert.equal(formatNumber(1234.5), (1234.5).toLocaleString('it-CH'));
  applyMessages('en', texts({}, 'en-GB'), ['it-CH']);
  assert.equal(formatDay(day), '04/03/2026');
  applyMessages('en', texts({}, 'en-GB'), ['zh-CN', 'zh', 'en']);
  assert.equal(formatDay(day), '04/03/2026', 'a tag without a region does not stand for the USA');
});

test('a wanted language finds the file that speaks it', () => {
  assert.equal(matchLocale(['fr', 'it-CH', 'en']), 'it');
  assert.equal(matchLocale(['zh-TW']), 'zh-CN');
  assert.equal(matchLocale([undefined, null, 'fr']), undefined);
});

test('every text of every language can be formatted', () => {
  const folder = new URL('../messages/', import.meta.url);
  for (const file of readdirSync(folder)) {
    const messages = JSON.parse(readFileSync(new URL(file, folder), 'utf8')) as Messages;
    applyMessages(file.slice(0, -5) as 'en', messages);
    for (const [area, group] of Object.entries(messages)) {
      if (area !== 'meta') {
        for (const name of Object.keys(group)) {
          const any = new Proxy({}, { get: (_, name) => (typeof name === 'string' ? 2 : undefined), has: () => true, getOwnPropertyDescriptor: () => ({ configurable: true, enumerable: true, value: 2 }) });
          const text = group[name].includes('<') ? '' : say(`${area}.${name}` as MessageKey, any as Record<string, number>);
          assert.ok(!text.includes('{') || group[name].includes("'{"), `${file} ${area}.${name}: ${text}`);
        }
      }
    }
  }
});
