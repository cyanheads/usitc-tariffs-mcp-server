/**
 * @fileoverview Literal and numeric filters for General Note pages.
 * @module tests/services/tariffs/general-note-search
 */
import { expect, it } from 'vitest';
import { normalizeNoteFind, notePageMatches } from '@/services/tariffs/general-note-search.js';

it.each([
  ['8507.30', '8507.10 through\n8507.50', true],
  ['8507.60', '8507.10 through 8507.50', false],
  ['8507.60', '8507.20 through 8507.80', true],
  ['8507.30', '8507.10 and 8507.50', false],
  ['8507.30', 'a change from subheading 8507.10 to subheading 8507.50', false],
  ['8507.30', '8507.10, 8507.50', false],
  ['8507.30', '8507.50 through 8507.10', false],
  ['850730', '8507.10–8507.50', true],
  ['8507-30-00', 'heading 8507.', true],
  ['8507 30 00 10', 'subheading 8507.30', true],
  ['8507.30.0010', '8507.30.00.11', false],
  ['8507.30.0010', '8507.30.00.10', true],
  ['850730', '18507.30 or 8507.302', false],
  ['850730', '8507300', false],
  ['8702.30', '8701 to 8705', true],
  ['2520.30', '2518 through subheading 2530.20', true],
  ['2530.30', '2518 through subheading 2530.20', false],
  ['0101.10', '0101.10.00', true],
  [' Saint viNCent and the Grenadines ', 'Saint Vincent and the\r\n  Grenadines', true],
  ['  ', 'Any page', true],
  ['Togo', 'Kenya', false],
] as const)('find %s in %s = %s', (find, text, expected) => {
  expect(notePageMatches(normalizeNoteFind(find))(text)).toBe(expected);
});
