/**
 * @fileoverview Lossless Chapter 99 passage extraction and bounded legal-reference evidence indexing.
 * @module services/chapter99/chapter99-index
 */
import { createHash } from 'node:crypto';
import { serviceUnavailable, validationError } from '@cyanheads/mcp-ts-core/errors';
import { type DefaultTreeAdapterTypes, parseFragment } from 'parse5';
import { visibleDescription } from '../tariffs/rank-search-rows.js';
import { chapter99Context } from './chapter99-context.js';
import { containingHeadings } from './containing-headings.js';
import { countCountryNames } from './country-headings.js';

type Node = DefaultTreeAdapterTypes.Node;
type Element = DefaultTreeAdapterTypes.Element;

/** Edition and original response-byte digest supplied by the source boundary. */
export interface Chapter99Source {
  release: string;
  sourceDigest: string;
}

/** A complete document-order passage; text is never trimmed. */
export interface NotePassage {
  codeMentions: string[];
  compilerNotice: boolean;
  listCodes: string[];
  locatorStatus: 'recognized' | 'ambiguous';
  noteId: string;
  noteLocator: string;
  noteNumber?: string;
  ordinal: number;
  statusMention: boolean;
  subchapter?: string;
  subdivision?: string;
  text: string;
}

/** A bounded source link; descriptive children retain qualification rather than product inclusion. */
export interface ExplicitListLink {
  countryCode?: 'CN' | 'CA';
  countryScopeUncertain?: true;
  governingNoteId: string;
  grammar: 'same_note_enumeration' | 'same_subdivision_table' | 'owned_following_list';
  heading: string;
  listNoteId: string;
  qualified?: true;
}

/** The clearance limit every additional-duties reply states, base misses included. */
export const CLEARANCE_LIMITATION =
  'No candidate list, empty or not, establishes that no additional duty applies.';

/** Partial coverage facts, rather than an applicability or parser confidence claim. */
export interface Chapter99Coverage {
  ambiguousBlocks: number;
  limitations: string[];
  parsedListBlocks: number;
  parserVersion: string;
  sourceDigest: string;
  status: 'partial';
  supportedGrammar: string[];
  totalNoteBlocks: number;
  unresolvedReferenceBlocks: number;
}

/** In-memory normalized source index, with no fetch or persistence side effects. */
export interface Chapter99Index extends Chapter99Source {
  byId: Map<string, NotePassage>;
  context: ReturnType<typeof chapter99Context>;
  countryCounts: Map<string, number>;
  coverage: Chapter99Coverage;
  descriptions: Map<string, string[]>;
  links: ExplicitListLink[];
  mentions: Map<string, NotePassage[]>;
  passages: NotePassage[];
}

/** Exact matches and their governing/qualification passages; no applicability is computed. */
export interface Chapter99Evidence {
  countryRelation: 'named' | 'unknown' | 'different_country' | 'not_requested';
  kind: 'explicit_list_link' | 'same_passage_mention' | 'compiler_notice';
  matchedCode: string;
  matchLevel: 'exact' | 'rate_line' | 'statistical_subset' | 'containing_heading';
  noteId: string;
  noteLocator: string;
  relation: 'inclusion_candidate' | 'exclusion_or_exception' | 'context_only';
  role: 'product_list' | 'governing' | 'qualification' | 'mention';
  sourceCode?: string;
  statusMention: boolean;
}

/** A scalar-safe fragment; concatenation in fragmentIndex order reconstructs the passage. */
export interface NoteFragment {
  fragmentCount: number;
  fragmentIndex: number;
  text: string;
}

/** Status words in source text do not establish current enforceability. */
export const STATUS_MENTION = /\b(?:expired|terminated|suspended)\b/i;
const CODE = /(?<![\w.])(?:\d{4}\.\d{2}\.\d{2}(?:\.?\d{2})?|\d{10}|\d{8})(?!\w|\.[\w.])/g;
const EXCEPTION =
  /\b(?:except|other than|excluding|exclusions?|notwithstanding|do not apply|does not apply|shall not apply|not subject to)\b/i;
const HEADING_EXCEPTION =
  /^\s*Except as provided in headings?\s+99\d{2}\.\d{2}\.\d{2}(?:,\s*99\d{2}\.\d{2}\.\d{2})*(?:,?\s+(?:and|or)\s+99\d{2}\.\d{2}\.\d{2})?,\s*(?=(?:the\s+)?(?:articles?|products?)\b)/i;
// Preserve decimals, initialisms and line-wrapped enumerations. The source also uses '?' for quotes.
const CLAUSE_BREAK =
  /(?<!\b[A-Za-z])\.(?=\s)|;(?=\s+[A-Z][a-z])|(?<=\d)[ \t]*\r?\n\s*(?=[A-Z][a-z])/;
const BLOCKS = new Set([
  'div',
  'p',
  'li',
  'ul',
  'ol',
  'table',
  'tr',
  'br',
  'nl',
  'hr',
  'h1',
  'h2',
  'h3',
]);
const GRAMMARS = [
  'exact_code_tokens',
  'containing_heading',
  'heading_description',
  'same_note_enumeration',
  'same_subdivision_table',
  'owned_following_list',
  'qualified_co_mentions',
];

function digest(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

function element(node: Node): node is Element {
  return 'tagName' in node;
}

function ownText(node: Node): string {
  if (node.nodeName === '#text' && 'value' in node) return node.value;
  if (!('childNodes' in node)) return '';
  return node.childNodes
    .filter(
      (child) => !element(child) || !['ul', 'ol', 'table', 'li', 'div'].includes(child.tagName),
    )
    .map(ownText)
    .join('');
}

function codes(text: string): string[] {
  return [...new Set([...text.matchAll(CODE)].map((match) => match[0].replaceAll('.', '')))];
}

function noteCodes(text: string): string[] {
  return [...codes(text), ...containingHeadings(text, 'note')];
}

function chapter99Headings(digits: readonly string[]): string[] {
  return digits.filter((code) => code.startsWith('99') && code.length === 8);
}

/** Reviewed published product-of names; uncertain or qualified country scope remains unknown. */
export function productCountry(text: string): 'CN' | 'CA' | undefined {
  return countryScope(text.replace(HEADING_EXCEPTION, ''));
}

function countryScope(text: string, allowRepeated = false): 'CN' | 'CA' | undefined {
  if (EXCEPTION.test(text) || /\b(?:if|unless|provided that|subject to whether)\b/i.test(text))
    return undefined;
  let country: 'CN' | 'CA' | undefined;
  for (const scope of text.matchAll(/\bproducts? of\b(?:\s+(China|Canada)\b)?/gi)) {
    if (!scope[1] || (country && !allowRepeated)) return undefined;
    const next = scope[1].toLowerCase() === 'china' ? 'CN' : 'CA';
    if (country && country !== next) return undefined;
    const tail = text.slice(scope.index + scope[0].length);
    // A coordinated or alternative country is not an exclusive single-country scope.
    if (/^\s*(?:,(?!\s*as provided\b)|and\b|or\b|\/)/i.test(tail)) return undefined;
    country = next;
  }
  return country;
}

/** Compiler annotations remain source text but cannot supply a positive legal clause or list entry. */
function withoutCompilerNotices(text: string): string {
  const marker = /compiler[’']?s?\s+note\b\s*:?/gi;
  let cursor = 0;
  let result = '';
  for (const match of text.matchAll(marker)) {
    if (match.index < cursor) continue;
    const opening = text.lastIndexOf('[', match.index);
    if (opening < cursor || text.slice(opening + 1, match.index).trim()) {
      return result + text.slice(cursor, match.index);
    }
    result += text.slice(cursor, opening);
    let depth = 1;
    let end = opening + 1;
    for (; end < text.length && depth > 0; end++) {
      if (text[end] === '[') depth++;
      if (text[end] === ']') depth--;
    }
    if (depth > 0) return result;
    result += ' ';
    cursor = end;
  }
  return result + text.slice(cursor);
}

function unverifiedSubchapterLimitation(
  release: string,
  verified: { II: boolean; III: boolean },
): string | undefined {
  if (verified.II && verified.III) return undefined;
  if (!verified.II && !verified.III)
    return `Subchapter II and III membership is unverified for ${release}. Candidates and heading passages omit code-free subchapter notices, including any expiry. Use view "unmapped" with a published base commodity code to read unscoped compiler notices.`;
  if (!verified.II)
    return `Subchapter II membership is unverified for ${release}. Candidates and heading passages omit code-free Subchapter II notices, including any expiry. Use view "unmapped" with a published base commodity code to read unscoped compiler notices.`;
  return `Subchapter III membership is unverified for ${release}. Heading passages omit code-free Subchapter III notices. Use view "unmapped" with a published base commodity code to read unscoped compiler notices.`;
}

function key(passage: Pick<NotePassage, 'subchapter' | 'noteNumber' | 'subdivision'>): string {
  return `${passage.subchapter ?? 'chapter'}:${passage.noteNumber ?? '?'}:${passage.subdivision ?? ''}`;
}

/** Parse decoded source HTML. Missing chapter/note structure is an explicit failure. */
export function buildChapter99Index(
  html: string,
  source: Chapter99Source,
  rates: ReadonlyMap<string, { description: string }> = new Map(),
  signal?: AbortSignal,
): Chapter99Index {
  signal?.throwIfAborted();
  const document = parseFragment(html);
  const sourceId = digest(source.sourceDigest).slice(0, 12);
  const passages: NotePassage[] = [];
  let subchapter: string | undefined;
  let noteNumber: string | undefined;
  let subdivision: string | undefined;
  let recognized = false;
  let section = 'unknown';
  let previousNote = 0;
  let previousAlpha = '';
  let text = '';
  let listCodes: string[] = [];
  let sawChapter = false;
  let sawNotes = false;
  const listNodes = new Map<Element, number>();

  function flush(): void {
    if (!text) return;
    const ordinal = passages.length;
    const location = {
      ...(subchapter && { subchapter }),
      ...(noteNumber && { noteNumber }),
      ...(subdivision && { subdivision }),
    };
    const noteId = `${source.release}:${sourceId}:${recognized ? key(location) : `${subchapter ?? 'chapter'}:ambiguous`}:${ordinal}:${digest(text).slice(0, 16)}`;
    const codeMentions = noteCodes(text);
    const eligible = new Set(codeMentions);
    passages.push({
      ...location,
      noteId,
      ordinal,
      text,
      locatorStatus: recognized ? 'recognized' : 'ambiguous',
      noteLocator: `${subchapter ? `Subchapter ${subchapter}` : 'Chapter 99'} ${section} ${noteNumber ?? 'unlocated'}${subdivision ? `(${subdivision})` : ''}; block ${ordinal}`,
      codeMentions,
      listCodes: [...new Set(listCodes)].filter(
        (code) => !code.startsWith('99') && eligible.has(code),
      ),
      compilerNotice: /compiler[’']?s?\s+note/i.test(text),
      statusMention: STATUS_MENTION.test(text),
    });
    text = '';
    listCodes = [];
  }

  function resetNote(): void {
    noteNumber = undefined;
    subdivision = undefined;
    previousNote = 0;
    previousAlpha = '';
    recognized = false;
  }

  function visit(node: Node): void {
    if (node.nodeName === '#text' && 'value' in node) {
      text += node.value;
      return;
    }
    if (!('childNodes' in node)) return;
    if (element(node)) {
      const className = node.attrs.find((attr) => attr.name === 'class')?.value ?? '';
      const direct = ownText(node).trim();
      if (/misc_title\b/.test(className)) {
        if (/^CHAPTER\s+99$/i.test(direct)) sawChapter = true;
        const title = /^SUBCHAPTER\s+([IVXLCDM]+)\b/i.exec(direct);
        if (title) {
          flush();
          subchapter = title[1];
          resetNote();
        }
      }
      if (/misc_note_title\b/.test(className)) {
        flush();
        section = direct;
        sawNotes ||= /U\.S\.\s*Notes/i.test(direct);
        resetNote();
      }
      if (node.tagName === 'li') {
        flush();
        listNodes.set(node, passages.length);
        const attribute = node.attrs.find((attr) => attr.name === 'value')?.value.trim();
        const numbered = /^(\d+)\./.exec(direct);
        const alpha = /^(?:\(([a-z]+)\)|([a-z]+)\.)/.exec(direct);
        const label = numbered?.[0] ?? alpha?.[0];
        const agrees = attribute === label;
        const enumeration = direct.replace(/^(?:\([\da-z]+\)|[\da-z]+\.)\s*/, '').trim();
        const enumeratedCodes = codes(enumeration);
        if (enumeratedCodes.length === 1 && enumeration.replaceAll('.', '') === enumeratedCodes[0])
          listCodes.push(enumeratedCodes[0]);
        if (numbered) {
          const number = Number(numbered[1]);
          recognized = agrees && number === previousNote + 1 && /U\.S\.\s*Notes/i.test(section);
          if (agrees && number > previousNote) {
            noteNumber = numbered[1];
            previousNote = number;
            previousAlpha = '';
          }
          subdivision = undefined;
        } else if (alpha) {
          const value = alpha[1] ?? alpha[2] ?? '';
          const expected =
            previousAlpha === ''
              ? 'a'
              : previousAlpha.at(-1) === 'z'
                ? 'a'.repeat(previousAlpha.length + 1)
                : String.fromCharCode((previousAlpha.charCodeAt(0) || 96) + 1).repeat(
                    previousAlpha.length,
                  );
          recognized = agrees && Boolean(noteNumber) && value === expected;
          subdivision = recognized || value === previousAlpha ? value : undefined;
          if (recognized) previousAlpha = value;
        } else {
          recognized = false;
          subdivision = undefined;
        }
      }
      if (BLOCKS.has(node.tagName)) text += '\n';
      if (node.tagName === 'td' || node.tagName === 'th') {
        const exact = codes(direct);
        if (exact.length === 1 && direct.replaceAll('.', '') === exact[0]) listCodes.push(exact[0]);
        else if (/^\d{4}(?:\.?\d{2})?$/.test(direct)) listCodes.push(direct.replaceAll('.', ''));
      }
    }
    for (const child of node.childNodes) visit(child);
    if (element(node)) {
      if (node.tagName === 'td' || node.tagName === 'th') text += '\t';
      if (BLOCKS.has(node.tagName)) text += '\n';
    }
  }
  visit(document);
  flush();
  if (!sawChapter || !sawNotes || !passages.some((passage) => passage.noteNumber))
    throw serviceUnavailable('USITC Chapter 99 title and numbered U.S. notes are missing.', {
      reason: 'notes_structure_changed',
      retryable: false,
    });

  const unique = Map.groupBy(
    passages.filter(
      (passage) =>
        passage.noteNumber && (passage.subdivision || passage.locatorStatus === 'recognized'),
    ),
    key,
  );
  for (const entries of unique.values())
    if (entries.length > 1) for (const passage of entries) passage.locatorStatus = 'ambiguous';
  const links: ExplicitListLink[] = [];
  // DOM ownership bounds this grammar only; it never supplies or repairs a legal locator.
  for (const [node, ordinal] of listNodes) {
    const governor = passages[ordinal];
    if (!governor) continue;
    const direct = ownText(node).trim();
    const label = /^(\([a-z]+\))/.exec(direct)?.[1];
    if (!label || node.attrs.find((attr) => attr.name === 'value')?.value.trim() !== label)
      continue;
    const headings = chapter99Headings(codes(direct));
    const [heading] = headings;
    if (
      headings.length !== 1 ||
      !heading ||
      EXCEPTION.test(direct) ||
      /compiler[’']?s?\s+note/i.test(direct) ||
      !/^\([a-z]+\)\s*Heading\s+99\d{2}\.\d{2}\.\d{2}\s+applies to products\b/i.test(direct) ||
      !/\b(?:classified|described) in the following (?:8-digit subheadings|10-digit statistical reporting numbers)\b/i.test(
        direct,
      )
    )
      continue;
    const lists = node.childNodes.filter(
      (child): child is Element => element(child) && ['ul', 'ol'].includes(child.tagName),
    );
    const [list] = lists;
    if (lists.length !== 1 || !list) continue;
    const countryCode = productCountry(direct);
    const precision = /following (8|10)-digit/.exec(direct)?.[1];
    for (const child of list.childNodes) {
      if (!element(child) || child.tagName !== 'li') continue;
      const entry = ownText(child).trim();
      const itemLabel = /^(\(\d+\))\s*/.exec(entry);
      if (
        !itemLabel ||
        child.attrs.find((attr) => attr.name === 'value')?.value.trim() !== itemLabel[1] ||
        child.childNodes.some(
          (descendant) =>
            element(descendant) && ['ul', 'ol', 'table', 'li', 'div'].includes(descendant.tagName),
        )
      )
        continue;
      const targetOrdinal = listNodes.get(child);
      const target = targetOrdinal === undefined ? undefined : passages[targetOrdinal];
      const value = entry.slice(itemLabel[0].length);
      const exact = codes(value);
      const [firstCode] = exact;
      if (!target || !firstCode || exact.some((code) => code.startsWith('99'))) continue;
      const qualified =
        exact.length !== 1 ||
        value.replaceAll('.', '') !== firstCode ||
        firstCode.length !== Number(precision);
      links.push({
        heading,
        governingNoteId: governor.noteId,
        listNoteId: target.noteId,
        grammar: 'owned_following_list',
        ...(countryCode && { countryCode }),
        ...(!countryCode &&
          /\bproducts? of\b/i.test(direct) && { countryScopeUncertain: true as const }),
        ...(qualified && { qualified: true as const }),
      });
    }
  }
  for (const passage of passages) {
    if (passage.locatorStatus !== 'recognized') continue;
    const positive = withoutCompilerNotices(passage.text).split(EXCEPTION, 1)[0] ?? '';
    const references = [
      ...positive.matchAll(
        /(?:subheadings?\s+enumerated|products?\s+(?:enumerated|described|provided for))\s+in\s+(?:U\.S\.\s*)?note\s+(\d+)\s*\(([a-z]+)\)(?:\s+to\s+subchapter\s+([IVXLCDM]+))?/gi,
      ),
    ];
    for (const reference of references) {
      if (
        reference[1] !== passage.noteNumber ||
        (reference[3] && reference[3] !== passage.subchapter)
      )
        continue;
      const targets = unique.get(key({ ...passage, subdivision: reference[2] ?? '' }));
      const target = targets?.length === 1 ? targets[0] : undefined;
      if (target?.locatorStatus !== 'recognized' || target.listCodes.length === 0) continue;
      // Only a sentence naming one heading can establish a positive link. Decimal dots are not sentence boundaries.
      const sentenceStart = positive.lastIndexOf('. ', reference.index);
      const sentence = positive.slice(
        sentenceStart < 0 ? 0 : sentenceStart + 2,
        reference.index + reference[0].length,
      );
      const headings = chapter99Headings(codes(sentence));
      if (
        headings.length !== 1 ||
        !/\b(?:subject to|appl(?:y|ies)|imposed by|under heading)\b/i.test(sentence)
      )
        continue;
      const countryCode = countryScope(sentence, true);
      links.push({
        heading: headings[0] ?? '',
        governingNoteId: passage.noteId,
        listNoteId: target.noteId,
        grammar: 'same_note_enumeration',
        ...(countryCode && { countryCode }),
        ...(!countryCode &&
          /\bproducts? of\b/i.test(sentence) && { countryScopeUncertain: true as const }),
      });
    }
    const opening = positive.split('\t', 1)[0] ?? '';
    const headings = chapter99Headings(codes(opening));
    if (
      passage.listCodes.length &&
      headings.length === 1 &&
      /heading\s+99\d{2}\.\d{2}\.\d{2}\s+applies to products\b/i.test(opening) &&
      /enumerated in this subdivision/i.test(opening)
    ) {
      const countryCode = productCountry(opening);
      links.push({
        heading: headings[0] ?? '',
        governingNoteId: passage.noteId,
        listNoteId: passage.noteId,
        grammar: 'same_subdivision_table',
        ...(countryCode && { countryCode }),
        ...(!countryCode &&
          /\bproducts? of\b/i.test(opening) && { countryScopeUncertain: true as const }),
      });
    }
  }
  const deduplicatedLinks = [
    ...new Map(
      links.map((link) => [`${link.heading}:${link.governingNoteId}:${link.listNoteId}`, link]),
    ).values(),
  ];
  const mentions = new Map<string, NotePassage[]>();
  // Failed progression retains its text, never the preceding block's inferred legal locator.
  for (const passage of passages) {
    if (passage.locatorStatus !== 'ambiguous') continue;
    delete passage.noteNumber;
    delete passage.subdivision;
    passage.noteLocator = `${passage.subchapter ? `Subchapter ${passage.subchapter}` : 'Chapter 99'}; ambiguous document-order block ${passage.ordinal}`;
  }
  for (const passage of passages)
    for (const code of passage.codeMentions) {
      const entries = mentions.get(code) ?? [];
      entries.push(passage);
      mentions.set(code, entries);
    }
  const linked = new Set(deduplicatedLinks.map((link) => link.listNoteId));
  const headings = new Set<string>();
  const descriptions = new Map<string, string[]>();
  const countryCounts = new Map<string, number>();
  for (const [heading, row] of rates) {
    signal?.throwIfAborted();
    if (heading.length !== 8 || !heading.startsWith('99')) continue;
    headings.add(heading);
    const visible = visibleDescription(row.description);
    if (heading.startsWith('9903')) countCountryNames(countryCounts, visible);
    for (const code of [...codes(row.description), ...containingHeadings(visible, 'description')]) {
      if (code.startsWith('99')) continue;
      const entries = descriptions.get(code) ?? [];
      entries.push(heading);
      descriptions.set(code, entries);
    }
  }
  const context = chapter99Context(source.release, headings, passages);
  const unverifiedWarning = unverifiedSubchapterLimitation(source.release, context.verified);
  return {
    ...source,
    byId: new Map(passages.map((passage) => [passage.noteId, passage])),
    context,
    countryCounts,
    descriptions,
    passages,
    links: deduplicatedLinks,
    mentions,
    coverage: {
      status: 'partial',
      parserVersion: 'chapter99-5',
      sourceDigest: source.sourceDigest,
      supportedGrammar: GRAMMARS,
      totalNoteBlocks: passages.length,
      parsedListBlocks: linked.size,
      unresolvedReferenceBlocks: passages.filter(
        (passage) =>
          passage.codeMentions.some((code) => !code.startsWith('99')) &&
          !linked.has(passage.noteId),
      ).length,
      ambiguousBlocks: passages.filter((passage) => passage.locatorStatus === 'ambiguous').length,
      limitations: [
        ...(unverifiedWarning ? [unverifiedWarning] : []),
        'Indexed references include exact 8/10-digit mentions, 4/6-digit entries in note lists and explicit heading descriptions, and bounded same-note list links. Chapter and reviewed subchapter context does not establish applicability.',
        'DOM nesting does not establish legal hierarchy; conflicting labels remain ambiguous.',
        'Product-independent provisions, ranges, external annexes, derivative/content tests and legal applicability are not determined.',
        'Country scope recognizes reviewed positive products-of-China or Canada phrasing, including a leading heading-only exception or a repeated country in a positive list clause; other or qualified wording remains unknown.',
        'Published status words do not establish current enforceability.',
        CLEARANCE_LIMITATION,
      ],
    },
  };
}

/** Retrieve all evidence for a verified base rate line or statistical number. */
export function findChapter99Evidence(
  index: Chapter99Index,
  input: { code: string; verifiedBase8?: string; countryCode?: string },
): {
  evidence: Chapter99Evidence[];
  descriptions: Array<{
    sourceCode: string;
    matchedCode: string;
    matchLevel: Chapter99Evidence['matchLevel'];
  }>;
  unmappedEvidence: Chapter99Evidence[];
  coverage: Chapter99Coverage & { unmappedEvidenceCount: number };
} {
  if (!/^(?:\d{8}|\d{10})$/.test(input.code) || input.code.startsWith('99'))
    throw new Error('A base commodity code of 8 or 10 digits is required.');
  if (
    input.verifiedBase8 &&
    (!/^\d{8}$/.test(input.verifiedBase8) || !input.code.startsWith(input.verifiedBase8))
  )
    throw new Error('Verified rate-line parent must be the matching 8-digit code.');
  const matched = new Map<string, Chapter99Evidence['matchLevel']>([[input.code, 'exact']]);
  if (input.code.length === 10 && input.verifiedBase8)
    matched.set(input.verifiedBase8, 'rate_line');
  if (input.code.length === 8)
    for (const keys of [index.mentions, index.descriptions])
      for (const code of keys.keys())
        if (code.length === 10 && code.startsWith(input.code))
          matched.set(code, 'statistical_subset');
  for (const length of [4, 6]) matched.set(input.code.slice(0, length), 'containing_heading');
  const evidence: Chapter99Evidence[] = [];
  const descriptions = [...matched].flatMap(([matchedCode, matchLevel]) =>
    (index.descriptions.get(matchedCode) ?? []).map((sourceCode) => ({
      matchedCode,
      matchLevel,
      sourceCode,
    })),
  );
  const unmappedEvidence: Chapter99Evidence[] = [];
  for (const [matchedCode, matchLevel] of matched)
    for (const passage of index.mentions.get(matchedCode) ?? []) {
      const links = index.links.filter(
        (link) =>
          link.listNoteId === passage.noteId &&
          (passage.listCodes.includes(matchedCode) || link.grammar === 'owned_following_list'),
      );
      function record(
        target: NotePassage,
        sourceCode: string | undefined,
        relation: Chapter99Evidence['relation'],
        role: Chapter99Evidence['role'],
        link?: ExplicitListLink,
      ): Chapter99Evidence {
        // Compiler annotations never carry a positive relation of their own.
        const notice = target.compilerNotice && relation !== 'inclusion_candidate';
        return {
          kind: notice ? 'compiler_notice' : link ? 'explicit_list_link' : 'same_passage_mention',
          relation: notice ? 'context_only' : relation,
          role,
          noteId: target.noteId,
          noteLocator: target.noteLocator,
          ...(sourceCode && { sourceCode }),
          matchedCode,
          matchLevel,
          countryRelation: !input.countryCode
            ? 'not_requested'
            : !link?.countryCode
              ? 'unknown'
              : input.countryCode === link.countryCode
                ? 'named'
                : 'different_country',
          statusMention: target.statusMention,
        };
      }
      const inList =
        links.length > 0 && noteCodes(withoutCompilerNotices(passage.text)).includes(matchedCode);
      for (const link of links) {
        const relation = inList && !link.qualified ? 'inclusion_candidate' : 'context_only';
        evidence.push(record(passage, link.heading, relation, 'product_list', link));
        if (passage.compilerNotice)
          evidence.push({
            ...record(passage, link.heading, 'context_only', 'qualification', link),
            kind: 'compiler_notice',
          });
        const governing = index.byId.get(link.governingNoteId);
        if (governing && governing !== passage)
          evidence.push(record(governing, link.heading, 'context_only', 'governing', link));
        // Every uniquely located sibling is reachable as qualification context; no scope is inferred from it.
        for (const sibling of index.mentions.get(link.heading) ?? [])
          if (
            sibling !== governing &&
            sibling !== passage &&
            sibling.locatorStatus === 'recognized' &&
            sibling.subchapter === passage.subchapter &&
            sibling.noteNumber === passage.noteNumber
          )
            evidence.push(record(sibling, link.heading, 'context_only', 'qualification', link));
      }
      if (links.length === 0) {
        const headings = chapter99Headings(passage.codeMentions);
        const exceptionHeadings = passage.text
          .split(CLAUSE_BREAK)
          .filter((clause) => EXCEPTION.test(clause))
          .map(noteCodes)
          .filter((mentions) => mentions.includes(matchedCode))
          .map(chapter99Headings);
        const relation = (heading?: string) =>
          exceptionHeadings.some(
            (scoped) => !heading || scoped.length === 0 || scoped.includes(heading),
          )
            ? ('exclusion_or_exception' as const)
            : ('context_only' as const);
        if (headings.length && passage.locatorStatus === 'recognized')
          for (const heading of headings)
            evidence.push(record(passage, heading, relation(heading), 'mention'));
        else unmappedEvidence.push(record(passage, undefined, relation(), 'mention'));
      }
    }
  function deduplicate(items: Chapter99Evidence[]): Chapter99Evidence[] {
    return [
      ...new Map(
        items.map((item) => [
          `${item.noteId}:${item.sourceCode}:${item.matchedCode}:${item.kind}:${item.role}:${item.relation}`,
          item,
        ]),
      ).values(),
    ];
  }
  const unmatched = deduplicate(unmappedEvidence);
  return {
    evidence: deduplicate(evidence),
    descriptions,
    unmappedEvidence: unmatched,
    coverage: { ...index.coverage, unmappedEvidenceCount: unmatched.length },
  };
}

/** Retrieve one complete passage as ordered fragments of at most 2,000 UTF-8 bytes. */
export function getChapter99Fragments(index: Chapter99Index, noteId: string): NoteFragment[] {
  const passage = index.byId.get(noteId);
  if (!passage)
    throw validationError('Passage does not belong to this edition and source digest.', {
      reason: 'note_not_found',
    });
  const texts: string[] = [];
  let fragment = '';
  let bytes = 0;
  for (const scalar of passage.text) {
    const size = Buffer.byteLength(scalar, 'utf8');
    if (bytes + size > 2000) {
      texts.push(fragment);
      fragment = '';
      bytes = 0;
    }
    fragment += scalar;
    bytes += size;
  }
  if (fragment) texts.push(fragment);
  return texts.map((text, fragmentIndex) => ({
    fragmentIndex,
    fragmentCount: texts.length,
    text,
  }));
}
