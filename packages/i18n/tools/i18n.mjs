// Languages are files in packages/i18n/messages (the apps) and backend/AiNative.Domain/Localization/Messages (the server).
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

const files = read(folder);
const languages = Object.keys(files);
/** The texts of the server: error messages, titles, the first records of a new workspace. */
const serverFolder = 'backend/AiNative.Domain/Localization/Messages';
const serverFiles = read(join(root, serverFolder));

function read(directory) {
  const names = readdirSync(directory).filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5)).sort();
  return Object.fromEntries(names.map((language) => [language, JSON.parse(readFileSync(join(directory, `${language}.json`), 'utf8'))]));
}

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

      if (typeof text !== 'string' || !text) {
        problems.push(`${at} is empty`);
        continue;
      }

      if (/[^\P{Cc}\n]/u.test(text) || /\\n/.test(text)) {
        problems.push(`${at} has a control character, or \\n written out`);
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

function* sources(directory, wanted) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      yield* sources(path, wanted);
    } else if (wanted(entry.name)) {
      yield path;
    }
  }
}

/** Chinese text in the code (comments aside), and the keys the code uses. */
function checkSources() {
  const used = new Set();
  const keys = flatten(files[REFERENCE]);
  for (const app of ['apps/web/src', 'apps/mobile/src']) {
    for (const path of sources(join(root, app), (file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))) {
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

/**
 * Lines whose Chinese is no text for people, and says why: `// i18n-ignore: reason` at the end of the line, a region from
 * i18n-ignore-start to i18n-ignore-end, or i18n-ignore-file for a whole file (prompts, for example, which only models read).
 */
function ignoredLines(code) {
  if (/i18n-ignore-file: \S/.test(code)) {
    return () => true;
  }

  const ignored = new Set();
  let region = false;
  code.split('\n').forEach((line, index) => {
    region = /i18n-ignore-start: \S/.test(line) || (region && !line.includes('i18n-ignore-end'));
    if (region || /i18n-ignore: \S/.test(line)) {
      ignored.add(index + 1);
    }
  });
  return (line) => ignored.has(line);
}

/** The strings of a C# file with their position; comments and characters are skipped. */
function* csharpStrings(code) {
  const token = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\\n])+'|\$*("{3,})[\s\S]*?\1(?!")|(?:@\$?|\$@)"(?:""|[^"])*"|\$?"(?:\\.|[^"\\\n])*"/g;
  for (const match of code.matchAll(token)) {
    if (!/^(\/|')/.test(match[0])) {
      yield { text: match[0], index: match.index };
    }
  }
}

/** The same for the server: Chinese strings, the keys given to L(...) and the parameters that go with them. */
function checkServer() {
  const texts = flatten(serverFiles[REFERENCE]);
  const used = new Set();
  const projects = ['Domain', 'Contracts', 'Application', 'Infrastructure', 'Api'].map((name) => `backend/AiNative.${name}`);
  for (const project of projects) {
    for (const path of sources(join(root, project), (file) => file.endsWith('.cs'))) {
      const name = relative(root, path).replaceAll('\\', '/');
      if (/\/(obj|bin|Migrations)\//.test(name)) {
        continue;
      }

      const code = readFileSync(path, 'utf8');
      const at = (index) => `${name}:${code.slice(0, index).split('\n').length}`;
      const pending = PENDING.some((prefix) => name.startsWith(prefix));
      const ignored = ignoredLines(code);
      for (const { text, index } of csharpStrings(code)) {
        const key = text.replace(/^"|"$/g, '');
        if (texts.has(key)) {
          used.add(key);
        } else if (!pending && CHINESE.test(text) && !ignored(code.slice(0, index).split('\n').length)) {
          problems.push(`${at(index)}: text belongs in ${serverFolder}: ${text.trim().slice(0, 60)}`);
        }
      }

      if (!name.includes('/Localization/') && !name.endsWith('/ValidationRules.cs')) {
        for (const call of code.matchAll(/(?<![\w.])L\((?!")/g)) {
          problems.push(`${at(call.index)}: L(...) takes the key itself, so that this check finds it`);
        }
      }

      for (const call of code.matchAll(/(?<![\w.])L\("([^"]+)"/g)) {
        if (!texts.has(call[1])) {
          problems.push(`${at(call.index)}: there is no text ${call[1]}`);
          continue;
        }

        const given = [...argumentsOf(code, call.index + 1).matchAll(/\("(\w+)",/g)].map((m) => m[1]).sort().join(', ');
        const taken = [...describe(texts.get(call[1])).params.keys()].sort().join(', ');
        if (given !== taken) {
          problems.push(`${at(call.index)}: ${call[1]} takes (${taken}), the code gives (${given})`);
        }
      }
    }
  }

  for (const key of texts.keys()) {
    if (!used.has(key)) {
      problems.push(`${serverFolder}: nobody uses ${key}`);
    }
  }
}

/** The arguments of a call, without what stands inside a nested L(...). */
function argumentsOf(code, open) {
  let depth = 0;
  let end = open;
  for (; end < code.length; end += 1) {
    if (code[end] === '"') {
      end = code.indexOf('"', end + 1);
    } else if (code[end] === '(') {
      depth += 1;
    } else if (code[end] === ')') {
      depth -= 1;
      if (depth === 0) {
        break;
      }
    }
  }

  let inside = code.slice(open + 1, end);
  for (let nested = inside.search(/(?<![\w.])L\(/); nested >= 0; nested = inside.search(/(?<![\w.])L\(/)) {
    inside = inside.slice(0, nested) + inside.slice(nested + 2 + argumentsOf(inside, nested + 1).length);
  }

  return inside;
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
  checkLanguages(serverFolder, serverFiles, true);
  if (Object.keys(serverFiles).join() !== languages.join()) {
    problems.push(`${serverFolder} has ${Object.keys(serverFiles).join(', ')}, the apps have ${languages.join(', ')}`);
  }

  checkServer();
  if (problems.length) {
    console.error(problems.join('\n'));
    console.error(`\n${problems.length} problem(s)`);
    process.exit(1);
  }

  console.log(`${languages.length} languages, ${flatten(files[REFERENCE]).size} texts in the apps, ${flatten(serverFiles[REFERENCE]).size} on the server: complete`);
}
