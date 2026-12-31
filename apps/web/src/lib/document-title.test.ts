import assert from 'node:assert/strict';
import { test } from 'node:test';
import { showTitle } from './document-title.ts';

/** A document as browsers have it: reading the title strips and collapses its spaces, every write is a change to observe. */
function browserDocument() {
  let stored = '';
  return {
    writes: 0,
    get title() {
      return stored.replace(/[\t\n\f\r ]+/g, ' ').trim();
    },
    set title(value: string) {
      stored = value;
      this.writes += 1;
    },
  };
}

for (const title of ['Rossi  S.p.A. · Orochi', 'Nuovo oggetto\r · Orochi', ' Orochi ', 'Orochi']) {
  test(`the title ${JSON.stringify(title)} is written once`, () => {
    const document = browserDocument();
    showTitle(document, title);
    showTitle(document, title);
    assert.equal(document.writes, 1);
  });
}
