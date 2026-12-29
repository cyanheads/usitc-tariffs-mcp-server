/**
 * @fileoverview Bounded product references shorter than a legal tariff line.
 * @module services/chapter99/containing-headings
 */

// Keep full numbers whole: they can establish a list but never contribute a shorter prefix.
const TOKEN =
  /(?<![\w.]|\d[-/])(?:\d{4}\.\d{2}\.\d{2}(?:\.?\d{2})?|\d{4}\.\d{2}|\d{10}|\d{8}|\d{6}|\d{4})(?!\w|\.[\w.]|[-/]\d)/g;
const RANGE = /^(?:[-–—?]|to|through)(?:\s+(?:sub)?headings?)?$/i;

/** Scan successive gaps once, including the tabs and newlines from rendered note tables. */
export function containingHeadings(text: string, source: 'note' | 'description'): Set<string> {
  const headings = new Set<string>();
  const run: string[] = [];
  let end = 0;
  let introduced = false;
  let numericColumn = false;
  let header = true;
  function finish() {
    if (source === 'description' ? introduced : !numericColumn && run.length >= 3) {
      for (const code of run) if (code.length <= 6) headings.add(code);
    }
    run.length = 0;
    header = true;
  }
  for (const token of text.matchAll(TOKEN)) {
    const gap = text.slice(end, token.index);
    end = token.index + token[0].length;
    const separator = gap.trim();
    if (RANGE.test(separator)) {
      run.pop();
      finish();
      continue;
    }
    const conjunction = /^,?\s*(?:and|or)$/i.test(separator);
    if (!run.length || !(conjunction || separator === ',' || (source === 'note' && !separator))) {
      finish();
      introduced = /\b(?:sub)?headings?$/i.test(separator);
      numericColumn =
        /\b(?:quotas?|quantities|quantity|weights?|kilograms?|kg|tons?|years?)\)?[:.]?$/i.test(
          separator,
        );
    }
    const digits = token[0].replaceAll('.', '');
    if (run.length && !/[\t\r\n]/.test(gap)) header = false;
    if (digits.startsWith('99') || digits.startsWith('00') || digits.slice(2, 4) === '00') {
      finish();
      continue;
    }
    run.push(digits);
    // A table's body can start with numbers too. Detect the year header before
    // a quantity row can turn it into what looks like a mixed tariff list.
    if (
      header &&
      !introduced &&
      run.length === 3 &&
      run.every(
        (code, index) => /^(?:19|20)\d\d$/.test(code) && Number(code) === Number(run[0]) + index,
      )
    )
      numericColumn = true;
    if (conjunction && source === 'note') finish();
  }
  finish();
  return headings;
}
