import { IntlMessageFormat } from 'intl-messageformat';
import type { MessageKey, MessageParams } from './generated';
import { getFormatLocale, getMessages, type Messages } from './locale';

/** The parameters of a text; a text without parameters takes none. */
type Args<K extends MessageKey, Extra = never> = MessageParams[K] extends undefined ? [] : [params: { [P in keyof MessageParams[K]]: MessageParams[K][P] | Extra }];

let formats = new Map<string, IntlMessageFormat>();
let formatsOf: Messages | null = null;

function formatOf(key: string): IntlMessageFormat | undefined {
  const messages = getMessages();
  if (messages !== formatsOf) {
    formats = new Map();
    formatsOf = messages;
  }

  const known = formats.get(key);
  if (known) {
    return known;
  }

  const dot = key.indexOf('.');
  const text = messages?.[key.slice(0, dot)]?.[key.slice(dot + 1)];
  if (text === undefined) {
    return undefined;
  }

  const format = new IntlMessageFormat(text, getFormatLocale());
  formats.set(key, format);
  return format;
}

/**
 * A text in the language in use. It reads the language when it is called, so call it while drawing or handling an event,
 * never once while a module loads; the apps draw everything anew when the language changes.
 */
export function t<K extends MessageKey>(key: K, ...[params]: Args<K>): string {
  return String(formatOf(key)?.format(params as Record<string, string | number> | undefined) ?? key);
}

/**
 * A text with elements inside: `<link>…</link>` in the text becomes what the function given as `link` returns.
 * The parts come back as a list, which React draws as it is.
 */
export function rich<K extends MessageKey, Element>(key: K, elements: Record<string, (children: (string | Element)[]) => Element>, ...[params]: Args<K>): (string | Element)[] {
  const parts = formatOf(key)?.format<Element>({ ...(params as Record<string, string | number> | undefined), ...elements } as never) as string | Element | (string | Element)[] | undefined;
  return parts === undefined ? [key] : Array.isArray(parts) ? parts : [parts];
}
