/**
 * @fileoverview Pure identifier normalization and edition-pinned HTS reference decoding.
 * @module services/reference/reference-service
 */
import { validationError } from '@cyanheads/mcp-ts-core/errors';
import { chapterLabelsSource, chapterSections } from './chapter-data.js';
import { isoCountryCodes } from './iso-countries.js';
import {
  column2Countries,
  decoderSourceEdition,
  generalNote3Url,
  programNames,
  qualificationNotice,
  quantityUnitNames,
  verifiedEditions,
} from './program-data.js';
import {
  statisticalNotesEdition,
  statisticalNotesUrl,
  statisticalUnits,
  verifiedStatisticalEditions,
} from './statistical-units.js';

/** A supported HTS classification precision, measured in digits. */
export type CodeLength = 4 | 6 | 8 | 10;
/** Canonical dotted identifier plus digits used for exact containment comparisons. */
export interface NormalizedCode {
  chapter: string;
  code: string;
  digits: string;
  heading: string;
  length: CodeLength;
}

/** Bare 4/6/8/10 digits, or dots at the conventional boundaries (including NNNN.NN.NNNN). */
const CODE_ALTERNATION = String.raw`\d{4}(?:\d{2}){0,3}|\d{4}\.\d{2}(?:\.\d{2}){0,2}|\d{4}\.\d{2}\.\d{4}`;
const CODE_FORM = new RegExp(`^(?:${CODE_ALTERNATION})$`);
const INPUT_CODE_ALTERNATION = String.raw`${CODE_ALTERNATION}|\d{4}(?:-\d{2}){1,3}|\d{4}(?: \d{2}){1,3}`;
const INPUT_CODE_FORM = new RegExp(`^(?:${INPUT_CODE_ALTERNATION})$`);

/**
 * A schema pattern and the message a caller receives when input fails it. `\s` matches exactly
 * what `trim()` removes, so each pattern admits the outer whitespace the normalizers strip. JSON
 * Schema carries no regex flags, so letter classes spell out both cases. Optional forms nest the
 * trailing `\s*` inside the optional group so no two whitespace runs compete for the same input.
 */
export interface InputPattern {
  readonly message: string;
  readonly pattern: RegExp;
}
/** Required `code` on the heading, duty and additional-duty tools; handlers keep per-tool lengths. */
export const CODE_INPUT: InputPattern = {
  pattern: new RegExp(String.raw`^\s*(?:${INPUT_CODE_ALTERNATION})\s*$`),
  message:
    'Write the code as 4, 6, 8 or 10 digits, bare or separated consistently by dots, hyphens or single spaces: 8507, 8507.60, 8507-60-00 or 8507 60 00 30. The dotted compact suffix 8507.60.0030 is also accepted.',
};
/** Optional `candidateCode`; blank means omitted, and the handler keeps the Chapter 99 checks. */
export const CANDIDATE_CODE_INPUT: InputPattern = {
  pattern: new RegExp(String.raw`^\s*(?:(?:${INPUT_CODE_ALTERNATION})\s*)?$`),
  message:
    'Use a returned Chapter 99 candidate number, bare or separated consistently by dots, hyphens or single spaces (99038803, 9903.88.03, 9903-88-03 or 9903 88 03), or omit candidateCode.',
};
/** Optional `countryCode`; blank means omitted, and the handler keeps ISO assignment. */
export const COUNTRY_INPUT: InputPattern = {
  pattern: /^\s*(?:[A-Za-z]{2}\s*)?$/,
  message:
    'Use a two-letter ISO 3166-1 alpha-2 country code such as CN or DE, or omit countryCode.',
};
/** Browse `chapter`; the handler keeps the 01–99 range. */
export const CHAPTER_INPUT: InputPattern = {
  pattern: /^\s*\d{1,2}\s*$/,
  message: 'Use a chapter number from 01 through 99, written as one or two digits (8, 08 or 85).',
};
/** Search `query`: at least one non-whitespace character. */
export const QUERY_INPUT: InputPattern = {
  pattern: /\S/,
  message: 'Supply nonblank commodity text or an HTS code prefix.',
};
/** Optional search `codePrefix`: a two-digit chapter or a 4/6/8-digit code; blank means omitted. */
export const CODE_PREFIX_INPUT: InputPattern = {
  pattern:
    /^\s*(?:(?:\d{2}|\d{4}(?:\d{2}){0,2}|\d{4}(?:\.\d{2}){1,2}|\d{4}(?:-\d{2}){1,2}|\d{4}(?: \d{2}){1,2})\s*)?$/,
  message:
    'Use a two-digit chapter or a four-, six- or eight-digit code, bare or separated consistently by dots, hyphens or single spaces (61, 6109, 6109.10, 6109-10-00 or 6109 10), or omit codePrefix.',
};

const SPI_CITATION = 'General Note 3(c)(i)';
const column2CountryCodes: ReadonlySet<string> = new Set(column2Countries.map(([code]) => code));

/** Normalize published identifiers using their original bare and dotted syntax. */
export function normalizeCode(
  input: string,
  allowedLengths: readonly CodeLength[] = [4, 6, 8, 10],
): NormalizedCode {
  const value = input.trim();
  if (!CODE_FORM.test(value)) {
    throw validationError('Use 4, 6, 8 or 10 digits with conventional HTS dot boundaries.', {
      reason: 'invalid_code',
    });
  }
  return normalizeCodeDigits(value.replaceAll('.', ''), allowedLengths);
}

/** Test whether an entire trimmed caller input is a supported HTS identifier. */
export function isInputCode(value: string): boolean {
  return INPUT_CODE_FORM.test(value);
}

/** Normalize a caller's code without widening published-source parsing. */
export function normalizeInputCode(
  input: string,
  allowedLengths: readonly CodeLength[] = [4, 6, 8, 10],
): NormalizedCode {
  const value = input.trim();
  if (!isInputCode(value)) {
    throw validationError(CODE_INPUT.message, { reason: 'invalid_code' });
  }
  return normalizeCodeDigits(value.replaceAll(/[. -]/g, ''), allowedLengths);
}

function normalizeCodeDigits(
  digits: string,
  allowedLengths: readonly CodeLength[],
): NormalizedCode {
  const length = digits.length;
  if (
    (length !== 4 && length !== 6 && length !== 8 && length !== 10) ||
    !allowedLengths.includes(length)
  ) {
    const last = allowedLengths.at(-1);
    const lengths =
      allowedLengths.length > 1 ? `${allowedLengths.slice(0, -1).join(', ')} or ${last}` : last;
    throw validationError(`Use an HTS identifier containing ${lengths} digits.`, {
      reason: 'invalid_code',
    });
  }
  const suffix = digits.slice(4).match(/\d{2}/g);
  return {
    code: [digits.slice(0, 4), ...(suffix ?? [])].join('.'),
    digits,
    length,
    chapter: digits.slice(0, 2),
    heading: digits.slice(0, 4),
  };
}

/** Canonical chapter (`61`) or 4/6/8-digit code (`6109.10`) prefix; blank means omitted. */
export function normalizeCodePrefix(input?: string): string | undefined {
  const value = input?.trim();
  if (!value) return undefined;
  return /^\d{2}$/.test(value) ? value : normalizeInputCode(value, [4, 6, 8]).code;
}

/** Chapters are strings in 01–99, including reserved chapters. */
export function normalizeChapter(input: string): string {
  const value = input.trim();
  if (!/^\d{1,2}$/.test(value) || Number(value) < 1 || Number(value) > 99) {
    throw validationError('Use a chapter number from 01 through 99.', { reason: 'invalid_code' });
  }
  return value.padStart(2, '0');
}

/** Blank optional country input is omitted; names, aliases and unassigned codes are rejected. */
export function normalizeCountryCode(input?: string): string | undefined {
  const value = input?.trim().toUpperCase();
  if (!value) return undefined;
  if (!isoCountryCodes.has(value))
    throw validationError('Use an assigned ISO 3166-1 alpha-2 country code.', {
      reason: 'invalid_country',
    });
  return value;
}

/** Normalize before cursor binding. USITC can split typographic possessives into two keywords. */
export function normalizeSearchQuery(input: string): string {
  const value = input.trim();
  if (isInputCode(value)) return normalizeInputCode(value).code;
  return value.replaceAll(/[’‘′＇`]/g, "'");
}

/** A symbol's name is decoded independently of country-list verification. */
export interface ProgramReference {
  countryListCoverage: 'unknown';
  kind: 'program';
  name: string;
  symbol: string;
}
const programs: readonly ProgramReference[] = programNames.map(([symbol, name]) => ({
  kind: 'program',
  symbol,
  name,
  countryListCoverage: 'unknown',
}));
const programBySymbol = new Map<string, { name: string; note: number | null }>(
  programNames.map(([symbol, name, note]) => [symbol, { name, note }]),
);

/**
 * Complete reviewed symbol decoder; no country relationship has been independently verified.
 * Citation, source and qualification text apply to every symbol and are stated once in `decoder`.
 */
export function listProgramReferences() {
  return {
    decoder: {
      sourceEdition: decoderSourceEdition,
      citation: SPI_CITATION,
      sourceUrl: generalNote3Url,
      conditionality: 'All legal requirements of the program must be met; General Note 3(a)(iii).',
      qualificationNotice,
    },
    items: programs,
  };
}

/**
 * Cite both reviewed tables at the record level. Keep GN3 units in their original order;
 * merge identical meanings and preserve the distinct published casing of symbols.
 */
export function listQuantityUnits() {
  const general = {
    sourceEdition: decoderSourceEdition,
    citation: 'General Note 3(g)',
    sourceUrl: generalNote3Url,
  };
  const statistical = {
    sourceEdition: statisticalNotesEdition,
    citation: 'General Statistical Note 4(d)',
    sourceUrl: statisticalNotesUrl(statisticalNotesEdition),
  };
  const items = quantityUnitNames.map<{
    kind: 'unit';
    symbol: string;
    meaning: string;
    citations: string[];
  }>(([symbol, meaning]) => ({
    kind: 'unit',
    symbol,
    meaning,
    citations: [general.citation],
  }));
  for (const [symbol, meaning] of statisticalUnits) {
    const shared = items.find((unit) => unit.symbol === symbol && unit.meaning === meaning);
    if (shared) shared.citations.push(statistical.citation);
    else items.push({ kind: 'unit', symbol, meaning, citations: [statistical.citation] });
  }
  return {
    decoder: {
      ...general,
      sources: [
        { ...general, verifiedEditions: [...verifiedEditions] },
        { ...statistical, verifiedEditions: [...verifiedStatisticalEditions] },
      ],
    },
    items,
  };
}

/** Published application navigation labels, retaining their source spelling and capture provenance. */
export function listChapterReferences() {
  const items = chapterSections.flatMap((section) =>
    section.chapters.map((chapter) => ({
      kind: 'chapter' as const,
      chapter: normalizeChapter(chapter.title.slice(8)),
      label: chapter.label,
      section: section.title.replace(/:$/, ''),
      sectionLabel: section.label,
      reserved: chapter.title === 'Chapter 77',
    })),
  );
  return {
    decoder: {
      sourceUrl: chapterLabelsSource,
      capturedAt: '2026-10-25',
      labelSource: 'published_application_navigation' as const,
      scheduleUrl: 'https://hts.usitc.gov/',
    },
    items,
  };
}

/** Identifier, inheritance and evidence semantics needed to interpret tariff responses. */
export function listIdentifierReferences() {
  return [
    {
      kind: 'identifier' as const,
      name: 'heading',
      digits: 4,
      format: 'NNNN',
      meaning: 'A heading; indentation, including unnumbered rows, establishes ancestry.',
    },
    {
      kind: 'identifier' as const,
      name: 'subheading',
      digits: 6,
      format: 'NNNN.NN',
      meaning: 'A six-digit classification subheading.',
    },
    {
      kind: 'identifier' as const,
      name: 'rate_line',
      digits: 8,
      format: 'NNNN.NN.NN',
      meaning: 'A U.S. rate line; preserve leading zeros and published duty columns.',
    },
    {
      kind: 'identifier' as const,
      name: 'statistical_number',
      digits: 10,
      format: 'NNNN.NN.NN.NN',
      meaning:
        'A statistical number; NNNN.NN.NNNN is also accepted. Blank rate columns inherit only from the matching eight-digit ancestor; an absent ancestor rate remains unpublished.',
    },
    {
      kind: 'identifier' as const,
      name: 'chapter_99',
      digits: 2,
      format: '99',
      meaning:
        'Additional-duty evidence is partial; a code mention or an empty candidate list does not determine applicability, enforceability or combined duties.',
    },
  ];
}

/** Published symbol annotation; an unknown symbol is retained without an invented program name. */
export interface SpecialProgram {
  countryListCoverage: 'unknown';
  countryRelation: 'unknown' | 'not_requested';
  name?: string;
  noteFollowUp?: { tool: 'usitc_get_general_note'; arguments: { note: number } };
  recognized: boolean;
  symbol: string;
}
/** A parsed clause retains the exact source slice as well as its rate text and symbols. */
export interface SpecialClause {
  end: number;
  programs: SpecialProgram[];
  rateText: string;
  start: number;
  text: string;
}
/** All source text remains available, including portions outside the supported clause grammar. */
export interface ParsedSpecial {
  clauses: SpecialClause[];
  decoder: {
    sourceEdition: string;
    citation: string;
    sourceUrl: string;
    qualificationNotice: string;
  };
  parseCoverage: 'complete' | 'partial';
  publishedText: string;
  referenceFollowUp: { tool: 'usitc_list_reference'; arguments: { topic: 'spi' } };
  unparsedText: string;
}

/** Parse balanced top-level comma-separated SPI lists; rates remain unevaluated source strings. */
export function parseSpecialCell(publishedText: string, countryCode?: string): ParsedSpecial {
  const country = normalizeCountryCode(countryCode);
  const clauses: SpecialClause[] = [];
  let depth = 0;
  let groupStart = -1;
  let consumed = 0;
  let recognizedAll = true;
  for (let index = 0; index < publishedText.length; index++) {
    const character = publishedText[index];
    if (character === '(') {
      if (depth === 0) groupStart = index;
      depth++;
    }
    if (character !== ')' || depth === 0) continue;
    depth--;
    if (depth !== 0) continue;
    const group = publishedText.slice(groupStart + 1, index);
    const prefix = publishedText.slice(consumed, groupStart);
    if (
      !/^\s*[A-Z]{1,3}[+*]?\s*(?:,\s*[A-Z]{1,3}[+*]?\s*)*$/.test(group) ||
      !prefix.trim() ||
      /[()]/.test(prefix)
    )
      continue;
    const symbols = group.split(',').map((symbol) => symbol.trim());
    const annotations = symbols.map((symbol): SpecialProgram => {
      const program = programBySymbol.get(symbol);
      if (!program) recognizedAll = false;
      return {
        symbol,
        recognized: program !== undefined,
        ...(program ? { name: program.name } : {}),
        ...(program?.note && {
          noteFollowUp: { tool: 'usitc_get_general_note', arguments: { note: program.note } },
        }),
        countryRelation: country ? 'unknown' : 'not_requested',
        countryListCoverage: 'unknown',
      };
    });
    clauses.push({
      text: publishedText.slice(consumed, index + 1),
      rateText: prefix.trim(),
      programs: annotations,
      start: consumed,
      end: index + 1,
    });
    consumed = index + 1;
  }
  const unparsedText = publishedText.slice(consumed);
  return {
    publishedText,
    clauses,
    decoder: {
      sourceEdition: decoderSourceEdition,
      citation: SPI_CITATION,
      sourceUrl: generalNote3Url,
      qualificationNotice,
    },
    referenceFollowUp: { tool: 'usitc_list_reference', arguments: { topic: 'spi' } },
    unparsedText,
    parseCoverage: !unparsedText.trim() && recognizedAll ? 'complete' : 'partial',
  };
}

/** Country comparison never selects a column or asserts preference eligibility. */
export function assessCountry(
  special: Pick<ParsedSpecial, 'clauses'>,
  countryCode: string | undefined,
  releaseName: string,
) {
  const country = normalizeCountryCode(countryCode);
  const verified = verifiedEditions.includes(releaseName);
  const editionMatches = releaseName === decoderSourceEdition || verified;
  return {
    ...(country ? { countryCode: country } : {}),
    ...(country
      ? {
          column2Listing: {
            status: !editionMatches
              ? ('unknown' as const)
              : column2CountryCodes.has(country)
                ? ('listed' as const)
                : ('not_listed' as const),
            citation: 'General Note 3(b)',
            sourceEdition: decoderSourceEdition,
            sourceUrl: generalNote3Url,
          },
        }
      : {}),
    eligibility: 'not_determined' as const,
    columnSelection: 'not_determined' as const,
    membershipCoverage: 'unknown' as const,
    decoderSourceEdition,
    editionMatches,
    recognizedSymbolCount: special.clauses
      .flatMap((clause) => clause.programs)
      .filter((program) => program.recognized).length,
    notice: country
      ? verified
        ? `Column 2 listing reports only membership in the General Note 3(b) list reviewed in ${decoderSourceEdition}, whose text was verified unchanged in ${releaseName}. Special-program country membership has not been independently verified. General and Column 2 selection remain unresolved.`
        : editionMatches
          ? 'Column 2 listing reports only membership in the edition-pinned General Note 3(b) list. Special-program country membership has not been independently verified. General and Column 2 selection remain unresolved.'
          : 'Column 2 listing is unknown because the current edition differs from the reviewed General Note 3(b) source. Special-program country membership has not been independently verified. General and Column 2 selection remain unresolved.'
      : 'No country was requested. Special-program country membership has not been independently verified. General and Column 2 selection remain unresolved.',
    qualificationNotice,
  };
}
