// Languages are files in packages/i18n/messages (the apps) and backend/AiNative.Domain/Localization (the server).
//   pnpm i18n:generate   writes src/generated.ts: the list of languages and the typed keys. Run it after changing a text file.
//   pnpm i18n:check      fails on a key or parameter that differs between languages, a text that cannot be formatted, a key
//                        nobody uses, and on Chinese text left in the code of the apps. CI runs it.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, TYPE } from '@formatjs/icu-messageformat-parser';
import ts from 'typescript';

/** The language that decides which keys and parameters exist. */
const REFERENCE = 'en';
/** Parts of the apps whose texts still stand in the code. A folder leaves this list once it is translated. */
const PENDING = JSON.parse(readFileSync(new URL('./pending.json', import.meta.url), 'utf8'));

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const folder = join(root, 'packages/i18n/messages');
const generated = join(root, 'packages/i18n/src/generated.ts');
const problems = [];

const languages = readdirSync(folder).filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5)).sort();
const files = Object.fromEntries(languages.map((language) => [language, JSON.parse(readFileSync(join(folder, `${language}.json`), 'utf8'))]));

/** Every text of a language as `area.key`, without `meta`. */
function flatten(messages) {
  return new Map(Object.entries(messages).filter(([area]) => area !== 'meta').flatMap(([area, texts]) => Object.entries(texts).map(([key, text]) => [`${area}.${key}`, text])));
}

/** The parameters of a text with their types, and the names of the elements in it. */
function describe(text) {
  const params = new Map();
  const tags = new Set();
  const plurals = [];
  const visit = (parts) => {
    for (const part of parts) {
      if (part.type === TYPE.tag) {
        tags.add(part.value);
        visit(part.children);
      } else if (part.type !== TYPE.literal && part.type !== TYPE.pound) {
        const type = part.type === TYPE.argument || part.type === TYPE.select ? 'string | number' : part.type === TYPE.date || part.type === TYPE.time ? 'Date' : 'number';
        if (params.get(part.value) !== 'number') {
          params.set(part.value, type);
        }

        if (part.type === TYPE.plural) {
          plurals.push(part);
        }

        Object.values(part.options ?? {}).forEach((option) => visit(option.value));
      }
    }
  };
  visit(parse(text));
  return { params, tags, plurals };
}

/** The type of a parameter is the strictest one any language needs: a plural in Italian asks for a number everywhere. */
function parameterTypes() {
  const all = new Map([...flatten(files[REFERENCE]).keys()].map((key) => [key, new Map()]));
  for (const language of languages) {
    for (const [key, text] of flatten(files[language])) {
      for (const [name, type] of describe(text).params) {
        const known = all.get(key);
        if (known && (!known.has(name) || type !== 'string | number')) {
          known.set(name, type);
        }
      }
    }
  }

  return all;
}

function render() {
  const lines = ['// Written by `pnpm i18n:generate` from the files in messages/. Do not edit.', '', '/** One entry for each language file; a new file adds its language here. */', 'export const loaders = {'];
  lines.push(...languages.map((l) => `  '${l}': () => import('../messages/${l}.json'),`), '};', '', 'export type Locale = keyof typeof loaders;', '');
  lines.push('/** What each language calls itself. */', 'export const names: Record<Locale, string> = {', ...languages.map((l) => `  '${l}': '${files[l].meta.name}',`), '};', '');
  lines.push('/** The parameters each text takes. */', 'export interface MessageParams {');
  for (const [key, params] of parameterTypes()) {
    lines.push(`  '${key}': ${params.size ? `{ ${[...params].map(([name, type]) => `${name}: ${type}`).join('; ')} }` : 'undefined'};`);
  }

  lines.push('}', '', 'export type MessageKey = keyof MessageParams;', '');
  return lines.join('\n');
}

function checkLanguages(where, all, plain) {
  const reference = flatten(all[REFERENCE]);
  for (const [language, messages] of Object.entries(all)) {
    const texts = flatten(messages);
    const categories = new Set(new Intl.PluralRules(language).resolvedOptions().pluralCategories);
    if (!plain && !(messages.meta?.name && messages.meta?.formats)) {
      problems.push(`${where}/${language}.json: meta needs "name" and "formats"`);
    }

    for (const key of reference.keys()) {
      if (!texts.has(key)) {
        problems.push(`${where}/${language}.json: ${key} is missing`);
      }
    }

    for (const [key, text] of texts) {
      const at = `${where}/${language}.json: ${key}`;
      if (!reference.has(key)) {
        problems.push(`${at} is not in ${REFERENCE}.json`);
        continue;
      }

      if (typeof text !== 'string' || !text.trim()) {
        problems.push(`${at} is empty`);
        continue;
      }

      if (language !== 'zh-CN' && CHINESE.test(text)) {
        problems.push(`${at} has Chinese characters or punctuation`);
      }

      let found;
      let expected;
      try {
        found = describe(text);
        expected = describe(reference.get(key));
      } catch (error) {
        problems.push(`${at} cannot be read: ${error.message}`);
        continue;
      }

      const names = (d) => [...d.params.keys(), ...[...d.tags].map((tag) => `<${tag}>`)].sort().join(', ');
      if (names(found) !== names(expected)) {
        problems.push(`${at} takes (${names(found)}), ${REFERENCE} takes (${names(expected)})`);
      }

      for (const plural of found.plurals) {
        const wrong = Object.keys(plural.options).filter((option) => !option.startsWith('=') && !categories.has(option));
        const missing = [...categories].filter((category) => category !== 'many' && !plural.options[category]);
        if (wrong.length || missing.length) {
          problems.push(`${at}: the plural of ${plural.value} needs ${[...categories].join(', ')}`);
        }
      }
    }
  }
}

const CHINESE = /[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/;

function* sources(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      yield* sources(path);
    } else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
      yield path;
    }
  }
}

/** Chinese text in the code (comments aside), and the keys the code uses. */
function checkSources() {
  const used = new Set();
  const keys = flatten(files[REFERENCE]);
  for (const app of ['apps/web/src', 'apps/mobile/src']) {
    for (const path of sources(join(root, app))) {
      const name = relative(root, path).replaceAll('\\', '/');
      const source = ts.createSourceFile(name, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, name.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const pending = PENDING.some((prefix) => name.startsWith(prefix));
      const visit = (node) => {
        const text = ts.isStringLiteralLike(node) || ts.isJsxText(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node) ? node.text : ts.isRegularExpressionLiteral(node) ? '' : undefined;
        if (text !== undefined) {
          if (keys.has(text)) {
            used.add(text);
          } else if (!pending && CHINESE.test(text)) {
            problems.push(`${name}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}: text belongs in packages/i18n/messages: ${text.trim().slice(0, 60)}`);
          }
        }

        ts.forEachChild(node, visit);
      };
      visit(source);
    }
  }

  for (const key of keys.keys()) {
    if (!used.has(key)) {
      problems.push(`messages: nobody uses ${key}`);
    }
  }
}

if (process.argv[2] === 'generate') {
  writeFileSync(generated, render());
  console.log(`${relative(root, generated)}: ${languages.join(', ')}, ${flatten(files[REFERENCE]).size} texts`);
} else {
  checkLanguages('packages/i18n/messages', files);
  if (!problems.length && readFileSync(generated, 'utf8').replaceAll('\r\n', '\n') !== render()) {
    problems.push('packages/i18n/src/generated.ts is out of date: run pnpm i18n:generate');
  }

  checkSources();
  if (problems.length) {
    console.error(problems.join('\n'));
    console.error(`\n${problems.length} problem(s)`);
    process.exit(1);
  }

  console.log(`${languages.length} languages, ${flatten(files[REFERENCE]).size} texts: complete`);
}
