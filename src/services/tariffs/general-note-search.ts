/**
 * @fileoverview General Note text and HTS reference matching, independent of PDF pagination.
 * @module services/tariffs/general-note-search
 */
import { isInputCode, normalizeInputCode } from '../reference/reference-service.js';

function fold(value: string): string {
  return value.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ');
}

/** Canonical cursor key and search text. A blank optional form field selects every page. */
export function normalizeNoteFind(value?: string): string | undefined {
  if (!value) return undefined;
  const query = fold(value);
  return isInputCode(query) ? normalizeInputCode(query).code : query || undefined;
}

/**
 * Read a whole reference before testing its precision. In particular the 8507 in 8507.10
 * does not denote heading 8507. USMCA also mixes endpoint precision ("2518 through
 * subheading 2530.20"). Do not infer ranges across comma lists or "and".
 */
const reference =
  /(?<![\w.])\d{4}(?:\.\d{2}(?:\.(?:\d{4}|\d{2}(?:\.\d{2})?))?|\d{2}(?:\d{2}){0,2})?(?!\w|\.\d)/gu;
// "8701 to 8705" names a range, "a change from heading X to heading Y" names a transformation.
const connector = /^(?: to | through (?:(?:sub)?headings? |tariff items? )?| ?[-–—] ?)$/u;

/** Return a predicate over whole PDF pages. Only the search copy loses line boundaries. */
export function notePageMatches(find: string | undefined): (text: string) => boolean {
  if (!find) return () => true;
  if (!isInputCode(find)) return (text) => fold(text).includes(find);
  const digits = normalizeInputCode(find).digits;
  const lower = digits.padEnd(10, '0');
  const upper = digits.padEnd(10, '9');
  return (text) => {
    const page = fold(text);
    let previousEnd = 0;
    let previous: string | undefined;
    for (const entry of page.matchAll(reference)) {
      const code = entry[0].replaceAll('.', '');
      if (code.startsWith(digits) || digits.startsWith(code)) return true;
      if (
        previous &&
        previous.padEnd(10, '0') <= upper &&
        code.padEnd(10, '9') >= lower &&
        connector.test(page.slice(previousEnd, entry.index))
      )
        return true;
      previous = code;
      previousEnd = entry.index + entry[0].length;
    }
    return false;
  };
}
