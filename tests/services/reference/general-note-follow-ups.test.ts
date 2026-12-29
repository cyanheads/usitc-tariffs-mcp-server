/**
 * @fileoverview General Note links in mixed Special-column clauses.
 * @module tests/services/reference/general-note-follow-ups
 */
import { expect, it } from 'vitest';
import { parseSpecialCell } from '@/services/reference/reference-service.js';

it('preserves unknown coverage and decoder provenance across clauses', () => {
  const cell = parseSpecialCell('Free (A*,KR,S+,NP,ZZ) 5% (B)', 'KE');
  expect(cell.parseCoverage).toBe('partial');
  expect(cell.decoder.sourceEdition).toBe('2026HTSRev21');
  expect(cell.referenceFollowUp).toEqual({
    tool: 'usitc_list_reference',
    arguments: { topic: 'spi' },
  });
  expect(cell.clauses.map(({ programs }) => programs.map(({ symbol }) => symbol))).toEqual([
    ['A*', 'KR', 'S+', 'NP', 'ZZ'],
    ['B'],
  ]);
  for (const program of cell.clauses.flatMap(({ programs }) => programs)) {
    expect(program.countryRelation).toBe('unknown');
    expect(program.countryListCoverage).toBe('unknown');
  }
});

it('directs only programs with dedicated notes to the published note numbers', () => {
  const cell = parseSpecialCell(
    'Free (A,A*,A+,AU,B,BH,C,CL,D,E,E*,IL,JO,JP,K,P,P+,L) 5% (R,MA,SG,OM,PE,KR,CO,PA,NP,S,S+,ZZ)',
  );
  expect(cell.clauses.flatMap(({ programs }) => programs.map((p) => p.noteFollowUp))).toEqual(
    [
      4,
      4,
      4,
      28,
      5,
      30,
      6,
      26,
      16,
      7,
      7,
      8,
      18,
      36,
      13,
      29,
      29,
      14,
      17,
      27,
      25,
      31,
      32,
      33,
      34,
      35,
      undefined,
      11,
      11,
      undefined,
    ].map((note) => note && { tool: 'usitc_get_general_note', arguments: { note } }),
  );
});
