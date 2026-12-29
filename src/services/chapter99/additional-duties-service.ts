/**
 * @fileoverview Edition-safe Chapter 99 candidate, evidence and complete-passage research.
 * @module services/chapter99/additional-duties-service
 */
import type { Context } from '@cyanheads/mcp-ts-core';
import { conflict, validationError } from '@cyanheads/mcp-ts-core/errors';
import {
  normalizeCode,
  normalizeCountryCode,
  normalizeInputCode,
} from '../reference/reference-service.js';
import {
  buildHeadingTree,
  DUTY_NODE_MISS_GUIDANCE,
  type HeadingNode,
  type NodeFollowUp,
  resolveDutyNode,
} from '../tariffs/heading-tree.js';
import {
  digestValue,
  PAGE_CAP,
  type PageCursor,
  packPage,
  readCursor,
  shortDigest,
} from '../tariffs/pagination.js';
import type { Source, TariffRow } from '../usitc/types.js';
import type { UsitcEditionSession, UsitcService } from '../usitc/usitc-service.js';
import { suspensionNotices } from './chapter99-context.js';
import {
  buildChapter99Index,
  type Chapter99Evidence,
  type Chapter99Index,
  CLEARANCE_LIMITATION,
  findChapter99Evidence,
  productCountry,
  STATUS_MENTION,
} from './chapter99-index.js';
import { pageChapter99Note, selectHeadingPassages } from './chapter99-passages.js';
import { countryHeadings } from './country-headings.js';

const TOOL = 'usitc_check_additional_duties';
const TTL_MS = 15 * 60_000;
const NOT_COMPUTED = [
  'in-force status',
  'stacking and precedence',
  'exclusions and exemptions',
  'origin qualification',
  'effective-date and in-transit conditions',
  'derivative-product inclusion',
  'content/value tests',
  'quota status',
  'CBP determinations',
  'combined duties',
];
const ZERO_NOTICE =
  'No Chapter 99 candidates were identified by the supported parser. Coverage is partial and this does not establish absence of additional duties. Call usitc_get_heading for the base classification and usitc_list_reference with topic identifiers for coverage guidance.';
const UNMAPPED_NOTICE =
  'Matching Chapter 99 passages could not be linked safely to a heading. Open coverage.unmappedFollowUp, then use each matching record’s followUp to read the complete passage for its noteId.';
const MISS_LIMITATION =
  'No notes search was performed because this exact base number does not exist.';
const NO_HEADING_PASSAGES =
  'No indexed Chapter 99 passages were found for this heading. Coverage is partial; this does not establish that the heading or its supporting notes are absent.';
const TEXT_RULE =
  'Decode the declared charset using the Web Encoding Standard; decode HTML entities; emit each text node once in document order, with line breaks at block and table-row boundaries and tabs between cells.';

/** One selected collection or source passage, with a schema-validated page limit. */
export interface AdditionalDutyInput {
  candidateCode?: string | undefined;
  code: string;
  countryCode?: string | undefined;
  cursor?: string | undefined;
  limit: number;
  noteCursor?: string | undefined;
  noteId?: string | undefined;
  view?: 'candidates' | 'evidence' | 'unmapped' | 'passages' | undefined;
}
type BaseArguments = {
  code: string;
  countryCode?: string;
  view: 'candidates' | 'evidence' | 'unmapped';
  candidateCode?: string;
  noteId?: string;
  limit: number;
};
type HeadingArguments = {
  code: string;
  view: 'passages';
  noteId?: string;
  limit: number;
};
type FollowUp = {
  tool: typeof TOOL;
  arguments: {
    code: string;
    countryCode?: string;
    view?: 'evidence' | 'unmapped';
    candidateCode?: string;
    noteId?: string;
    noteCursor?: string;
    limit?: number;
    cursor?: string;
  };
};
type Evidence = Omit<
  Chapter99Evidence,
  'kind' | 'matchedCode' | 'matchLevel' | 'noteId' | 'noteLocator'
> & {
  kind: Chapter99Evidence['kind'] | 'footnote' | 'heading_description';
  matchedCode?: string;
  matchLevel?: Chapter99Evidence['matchLevel'];
  noteId?: string;
  noteLocator?: string;
  scope?: 'unresolved';
  footnote?: NonNullable<TariffRow['footnotes']>[number];
  sourceNodeId?: string;
  sourceScope?: 'selected_row' | 'ancestor' | 'inherited_rate_source';
  inheritedColumns?: string[];
  followUp: FollowUp | NodeFollowUp | { tool: 'usitc_get_heading'; arguments: { code: string } };
};
type CompletedIndex = {
  charset: string;
  index: Chapter99Index;
  rates: Map<string, TariffRow>;
  digest: string;
  snapshotId: string;
  expiresAt: number;
  source: Source;
  ratesSourceUrl: string;
  notices: string[];
};

/** Legal ancestors of a node, nearest first, including unnamed rows. */
function ancestorsOf(row: HeadingNode, nodes: readonly HeadingNode[]): HeadingNode[] {
  const byId = new Map(nodes.map((node) => [node.nodeId, node]));
  const ancestors: HeadingNode[] = [];
  for (
    let parent = row.parentId ? byId.get(row.parentId) : undefined;
    parent;
    parent = parent.parentId ? byId.get(parent.parentId) : undefined
  )
    ancestors.push(parent);
  return ancestors;
}

function normalize(input: AdditionalDutyInput): BaseArguments | HeadingArguments {
  const code = normalizeInputCode(input.code, [8, 10]);
  const { limit } = input;
  const noteId = input.noteId?.trim() || undefined;
  if (code.chapter === '99') {
    if (code.digits.length !== 8)
      throw validationError('Use an eight-digit Chapter 99 heading for passage research.', {
        reason: 'invalid_code',
      });
    if (
      (input.view && input.view !== 'passages') ||
      input.candidateCode?.trim() ||
      input.countryCode?.trim() ||
      (noteId && input.cursor?.trim()) ||
      (!noteId && input.noteCursor?.trim())
    )
      throw validationError(
        'Use a Chapter 99 code with view passages and cursor, or with noteId and optional noteCursor.',
        { reason: 'invalid_selector' },
      );
    return { code: code.code, view: 'passages', ...(noteId && { noteId }), limit };
  }
  const countryCode = normalizeCountryCode(input.countryCode);
  const view = input.view ?? 'candidates';
  if (view === 'passages')
    throw validationError('View passages requires an eight-digit Chapter 99 heading.', {
      reason: 'invalid_selector',
    });
  const candidateCode = input.candidateCode?.trim()
    ? normalizeInputCode(input.candidateCode, [8]).code
    : undefined;
  if (candidateCode && (!candidateCode.startsWith('99') || view !== 'evidence'))
    throw validationError('candidateCode must be a Chapter 99 number and requires view evidence.', {
      reason: 'invalid_selector',
    });
  if (view === 'evidence' && !candidateCode)
    throw validationError('view evidence requires a returned candidateCode.', {
      reason: 'invalid_selector',
    });
  if (noteId && (candidateCode || input.cursor?.trim() || view !== 'candidates'))
    throw validationError(
      'Use noteId with code and optional countryCode, limit and noteCursor only.',
      { reason: 'invalid_selector' },
    );
  if (input.noteCursor?.trim() && !noteId)
    throw validationError('noteCursor requires its returned noteId.', {
      reason: 'invalid_selector',
    });
  return {
    code: code.code,
    ...(countryCode && { countryCode }),
    view,
    ...(candidateCode && { candidateCode }),
    ...(noteId && { noteId }),
    limit,
  };
}

/** One bounded completed index per source service; raw HTML and per-product results are never stored. */
export class AdditionalDutiesService {
  private completed: CompletedIndex | undefined;
  private readonly source: UsitcService;
  constructor(source: UsitcService) {
    this.source = source;
  }

  /** Verify the exact commodity row and expose every supported reference through a bounded selected view. */
  async check(input: AdditionalDutyInput, ctx: Context) {
    const args = normalize(input);
    const code = normalizeCode(args.code, [8, 10]);
    const cursor = readCursor(args.noteId ? input.noteCursor : input.cursor, TOOL, args);
    if (args.view === 'passages') return this.checkHeading(args, code.digits, cursor, ctx);
    const assembled = await this.source.assemble(ctx, async (session) => {
      ctx.signal?.throwIfAborted();
      const cached = this.currentIndex(session);
      if (cursor && (!cached || !cursor.snapshotId.startsWith(`${cached.snapshotId}~`)))
        throw conflict(
          'The completed Chapter 99 index expired, was evicted, or changed edition. Repeat without a cursor.',
          { reason: 'cursor_expired' },
        );
      const base = cursor
        ? await session.getRowsSnapshot(cursor.snapshotId.slice(cursor.snapshotId.indexOf('~') + 1))
        : await session.getHeading(code.heading);
      const nodes = buildHeadingTree(base.rows, code.heading);
      const row = resolveDutyNode(nodes, code.digits);
      if (!row) return { base, nodes, row, completed: undefined };
      const completed = cached ?? (await this.loadIndex(session, ctx.signal));
      return { base, nodes, row, completed };
    });
    const { base, nodes, row, completed } = assembled.data;
    const follow = (selector: Omit<FollowUp['arguments'], 'code' | 'countryCode'>): FollowUp => ({
      tool: TOOL,
      arguments: {
        code: args.code,
        ...(args.countryCode && { countryCode: args.countryCode }),
        ...selector,
      },
    });
    // Only the first candidates page carries the summary; every other page states partial status only.
    const summaryPage = args.view === 'candidates' && !args.noteId && !cursor;
    const partial = { status: 'partial' as const };
    if (!row || !completed) {
      const result = {
        release: assembled.release,
        source: base.source,
        notices: [...new Set([...assembled.notices, MISS_LIMITATION, CLEARANCE_LIMITATION])],
        code: args.code,
        found: false,
        view: args.noteId ? ('notes' as const) : args.view,
        page: { total: 0, returned: 0, effectiveLimit: Math.min(args.limit, PAGE_CAP) },
        coverage: summaryPage
          ? {
              ...partial,
              parserVersion: 'not_run',
              sourceDigest: '',
              supportedGrammar: [],
              totalNoteBlocks: 0,
              parsedListBlocks: 0,
              unresolvedReferenceBlocks: 0,
              ambiguousBlocks: 0,
              unmappedEvidenceCount: 0,
              unscopedCompilerNoticeCount: 0,
              // No unmappedFollowUp: the unmapped view of a missing base number misses again.
            }
          : partial,
        notComputed: NOT_COMPUTED,
        guidance: DUTY_NODE_MISS_GUIDANCE,
      };
      // guidance already carries the next call; an identical enrichment notice would repeat it.
      return { result, notice: undefined };
    }
    // Publish only an index whose complete source assembly passed the edition post-check.
    this.completed = completed;
    const ancestors = ancestorsOf(row, nodes);
    const base8 = row.rateLineCode ? normalizeCode(row.rateLineCode).digits : undefined;
    const found = findChapter99Evidence(completed.index, {
      code: code.digits,
      ...(base8 && { verifiedBase8: base8 }),
      ...(args.countryCode && { countryCode: args.countryCode }),
    });
    // The index keys codes by digits; replies use the canonical dotted form of every other tool.
    const published = (item: Chapter99Evidence): Evidence => ({
      ...item,
      ...(item.sourceCode && { sourceCode: normalizeCode(item.sourceCode).code }),
      matchedCode: normalizeCode(item.matchedCode).code,
      followUp: follow({ noteId: item.noteId }),
    });
    const evidence = found.evidence.map(published);
    const unmapped = found.unmappedEvidence.map(published);
    const referenced = new Set([...evidence, ...unmapped].map((item) => item.noteId));
    const context = completed.index.context;
    for (const passage of context.unscoped) {
      ctx.signal?.throwIfAborted();
      if (referenced.has(passage.noteId)) continue;
      unmapped.push({
        kind: 'compiler_notice',
        relation: 'context_only',
        role: 'qualification',
        scope: 'unresolved',
        noteId: passage.noteId,
        noteLocator: passage.noteLocator,
        statusMention: passage.statusMention,
        countryRelation: args.countryCode ? 'unknown' : 'not_requested',
        followUp: follow({ noteId: passage.noteId }),
      });
    }
    evidence.push(...this.footnotes(row, ancestors, args.code, code.heading, args.countryCode));
    const grouped = new Map<string, Evidence[]>();
    for (const item of evidence) {
      if (!item.sourceCode) {
        unmapped.push(item);
        continue;
      }
      const key = normalizeCode(item.sourceCode, [8]).digits;
      const entries = grouped.get(key) ?? [];
      entries.push(item);
      grouped.set(key, entries);
    }
    const descriptions = Map.groupBy(found.descriptions, (match) => match.sourceCode);
    for (const heading of descriptions.keys()) if (!grouped.has(heading)) grouped.set(heading, []);
    const unscopedCompilerNotices = unmapped.length - found.coverage.unmappedEvidenceCount;
    const evidenceNoteIds = new Set(evidence.flatMap((item) => (item.noteId ? [item.noteId] : [])));
    const countryLinks = Map.groupBy(
      completed.index.links.filter(
        (link) => evidenceNoteIds.has(link.listNoteId) || evidenceNoteIds.has(link.governingNoteId),
      ),
      (link) => link.heading,
    );
    const candidates = [...grouped].map(([digits, items]) => {
      ctx.signal?.throwIfAborted();
      const candidateCode = normalizeCode(digits).code;
      const rate = completed.rates.get(digits);
      const headingCountry = rate ? productCountry(rate.description) : undefined;
      const uncertainHeadingScope = Boolean(
        rate && /\bproducts? of\b/i.test(rate.description) && !headingCountry,
      );
      const headingRelation =
        !args.countryCode || !headingCountry
          ? undefined
          : args.countryCode === headingCountry
            ? 'named'
            : 'different_country';
      // The heading's own scope is counted once, independently of how it was discovered.
      const relations = [
        ...items.map((item) => item.countryRelation),
        ...(headingRelation ? [headingRelation] : []),
      ];
      const links = countryLinks.get(digits) ?? [];
      const scopes = new Set(links.flatMap((link) => (link.countryCode ? [link.countryCode] : [])));
      if (headingCountry) scopes.add(headingCountry);
      const conflictingCountryScope =
        scopes.size > 1 || (relations.includes('named') && relations.includes('different_country'));
      const countryRelation = !args.countryCode
        ? ('not_requested' as const)
        : conflictingCountryScope ||
            uncertainHeadingScope ||
            links.some((link) => link.countryScopeUncertain)
          ? ('unknown' as const)
          : relations.includes('named')
            ? ('named' as const)
            : headingRelation === 'different_country' ||
                (items.length > 0 &&
                  items.every((item) => item.countryRelation === 'different_country'))
              ? ('different_country' as const)
              : ('unknown' as const);
      const matches = descriptions.get(digits);
      if (rate && matches) {
        const statusMention = STATUS_MENTION.test(rate.description);
        for (const match of matches) {
          items.push({
            kind: 'heading_description',
            relation: 'context_only',
            role: 'mention',
            sourceCode: candidateCode,
            matchedCode: normalizeCode(match.matchedCode).code,
            matchLevel: match.matchLevel,
            countryRelation: headingRelation ?? (args.countryCode ? 'unknown' : 'not_requested'),
            statusMention,
            followUp: { tool: 'usitc_get_heading', arguments: { code: candidateCode } },
          });
        }
      }
      if (context.subchapters.get(digits) === 'II') {
        for (const passage of context.expiry) {
          items.push({
            kind: 'compiler_notice',
            relation: 'context_only',
            role: 'qualification',
            sourceCode: candidateCode,
            noteId: passage.noteId,
            noteLocator: passage.noteLocator,
            statusMention: passage.statusMention,
            countryRelation: args.countryCode ? 'unknown' : 'not_requested',
            followUp: follow({ noteId: passage.noteId }),
          });
        }
      }
      return {
        code: candidateCode,
        headingResolved: rate !== undefined,
        ...(rate && { description: rate.description, publishedRates: rate.publishedRates }),
        evidenceCount: items.length,
        compilerNoticeCount: items.filter((item) => item.kind === 'compiler_notice').length,
        evidenceFollowUp: follow({ view: 'evidence', candidateCode }),
        countryRelation,
        ...(countryRelation === 'different_country' && {
          countryNotice:
            'Outside the recognized exclusive country scope; evidence is retained for research.',
        }),
        legalStatus: 'not_determined' as const,
      };
    });
    if (args.countryCode) {
      const order = { named: 0, unknown: 1, different_country: 2, not_requested: 3 };
      candidates.sort((left, right) => order[left.countryRelation] - order[right.countryRelation]);
    }
    // Limitations are listed once, in every page's notices; coverage facts stay on the summary page.
    const { limitations, ...coverageFacts } = found.coverage;
    const envelope = {
      release: assembled.release,
      source: completed.source,
      notices: [...new Set([...assembled.notices, ...completed.notices, ...limitations])],
      code: args.code,
      found: true,
      coverage: partial,
      notComputed: NOT_COMPUTED,
    };
    const normalization = { charset: completed.charset, textRule: TEXT_RULE };
    const identity = {
      tool: TOOL,
      args,
      edition: assembled.release.name,
      digest: digestValue([completed.digest, base.digest]),
      snapshotId: `${completed.snapshotId}~${base.snapshotId}`,
      expiresAt: completed.expiresAt,
      limit: args.limit,
      cursor,
    };
    const notice =
      candidates.length === 0
        ? coverageFacts.unmappedEvidenceCount
          ? UNMAPPED_NOTICE
          : ZERO_NOTICE
        : undefined;
    if (args.noteId) {
      const noteId = args.noteId;
      if (
        !unmapped.some((item) => item.noteId === noteId) &&
        !grouped.values().some((items) => items.some((item) => item.noteId === noteId))
      )
        throw validationError(
          'noteId is not supporting evidence for this commodity and country query. Repeat without noteId to obtain valid passage references.',
          { reason: 'note_not_found' },
        );
      const result = {
        ...envelope,
        normalization,
        ...pageChapter99Note(completed.index, noteId, identity, follow, envelope.notices),
      };
      return { result, notice: undefined };
    }
    if (args.view === 'evidence' && args.candidateCode) {
      const candidateCode = args.candidateCode;
      const items = grouped.get(normalizeCode(candidateCode, [8]).digits);
      if (!items)
        throw validationError(
          'candidateCode must be returned by this commodity query. Repeat view candidates to obtain current candidate numbers.',
          { reason: 'invalid_selector' },
        );
      const result = packPage({
        ...identity,
        items,
        build: (selected, page) => ({
          ...envelope,
          view: 'evidence' as const,
          candidateCode,
          evidence: selected,
          page,
          ...(page.nextCursor && {
            nextCall: follow({
              view: 'evidence',
              candidateCode,
              limit: args.limit,
              cursor: page.nextCursor,
            }),
          }),
        }),
      });
      return { result, notice: undefined };
    }
    if (args.view === 'unmapped') {
      const result = packPage({
        ...identity,
        items: unmapped,
        build: (selected, page) => ({
          ...envelope,
          view: 'unmapped' as const,
          unmappedEvidence: selected,
          page,
          ...(page.nextCursor && {
            nextCall: follow({ view: 'unmapped', limit: args.limit, cursor: page.nextCursor }),
          }),
        }),
      });
      return { result, notice: undefined };
    }
    const summary = summaryPage && {
      ...(args.countryCode && {
        countryHeadings: countryHeadings(completed.index.countryCounts, args.countryCode),
      }),
      normalization,
      baseLine: {
        code: args.code,
        nodeId: row.nodeId,
        dutyFollowUp: {
          tool: 'usitc_lookup_duty_rate' as const,
          arguments: {
            code: args.code,
            ...(args.countryCode && { countryCode: args.countryCode }),
          },
        },
      },
      coverage: {
        ...coverageFacts,
        sourceDigest: shortDigest(coverageFacts.sourceDigest),
        unscopedCompilerNoticeCount: unscopedCompilerNotices,
        unmappedFollowUp: follow({ view: 'unmapped' }),
      },
      countryFilter: {
        mode: 'retain_unknown' as const,
        ...(args.countryCode && { countryCode: args.countryCode }),
        namedCount: candidates.filter((item) => item.countryRelation === 'named').length,
        unknownCount: candidates.filter((item) => item.countryRelation === 'unknown').length,
        differentCountryCount: candidates.filter(
          (item) => item.countryRelation === 'different_country',
        ).length,
      },
      collectionTotals: {
        candidates: candidates.length,
        evidence: candidates.reduce((total, candidate) => total + candidate.evidenceCount, 0),
        unmappedEvidence: coverageFacts.unmappedEvidenceCount,
        unscopedCompilerNotices,
      },
    };
    const result = packPage({
      ...identity,
      items: candidates,
      build: (selected, page) => ({
        ...envelope,
        ...summary,
        notices: suspensionNotices(
          envelope.notices,
          assembled.release.name,
          selected.map((item) => (item.headingResolved ? item.code : undefined)),
          context,
        ),
        view: 'candidates' as const,
        sourceUrl: completed.ratesSourceUrl,
        candidates: selected,
        page,
        ...(page.nextCursor && {
          nextCall: follow({ limit: args.limit, cursor: page.nextCursor }),
        }),
      }),
    });
    return { result, notice };
  }

  private currentIndex(session: UsitcEditionSession): CompletedIndex | undefined {
    if (
      this.completed &&
      (this.completed.expiresAt <= Date.now() ||
        this.completed.index.release !== session.release.name)
    )
      this.completed = undefined;
    return this.completed;
  }

  private async loadIndex(
    session: UsitcEditionSession,
    signal: AbortSignal | undefined,
  ): Promise<CompletedIndex> {
    const rateSnapshot = await session.getChapter('99');
    const notes = await session.getChapter99Source();
    const rates = new Map<string, TariffRow>();
    for (const rate of rateSnapshot.rows) {
      if (rate.htsno) rates.set(normalizeCode(rate.htsno).digits, rate);
    }
    const index = buildChapter99Index(
      notes.html,
      {
        release: session.release.name,
        sourceDigest: notes.digest,
      },
      rates,
      signal,
    );
    const digest = digestValue([
      index.sourceDigest,
      rateSnapshot.digest,
      index.coverage.parserVersion,
    ]);
    return {
      charset: notes.charset,
      index,
      rates,
      digest,
      snapshotId: `chapter99:${shortDigest(digest)}`,
      expiresAt: Date.now() + TTL_MS,
      source: notes.source,
      ratesSourceUrl: rateSnapshot.source.scheduleUrl,
      notices: [...new Set([...rateSnapshot.notices, ...notes.notices])],
    };
  }

  private async checkHeading(
    args: HeadingArguments,
    digits: string,
    cursor: PageCursor | undefined,
    ctx: Context,
  ) {
    const assembled = await this.source.assemble(ctx, (session) => {
      ctx.signal?.throwIfAborted();
      const cached = this.currentIndex(session);
      if (cursor && cursor.snapshotId !== cached?.snapshotId)
        throw conflict(
          'The completed Chapter 99 index expired, was evicted, or changed edition. Repeat without a cursor.',
          { reason: 'cursor_expired' },
        );
      return cached ? Promise.resolve(cached) : this.loadIndex(session, ctx.signal);
    });
    const completed = assembled.data;
    this.completed = completed;
    const passages = selectHeadingPassages(completed.index, digits);
    const envelope = {
      release: assembled.release,
      source: completed.source,
      notices: [
        ...new Set([
          ...assembled.notices,
          ...completed.notices,
          ...completed.index.coverage.limitations,
        ]),
      ],
      code: args.code,
      found: passages.length > 0,
      coverage: { status: 'partial' as const },
      notComputed: NOT_COMPUTED,
    };
    const identity = {
      tool: TOOL,
      args,
      edition: assembled.release.name,
      digest: completed.digest,
      snapshotId: completed.snapshotId,
      expiresAt: completed.expiresAt,
      limit: args.limit,
      cursor,
    };
    const follow = (selector: {
      noteId?: string;
      noteCursor?: string;
      cursor?: string;
      limit: number;
    }): FollowUp => ({
      tool: TOOL,
      arguments: { code: args.code, ...selector },
    });
    if (args.noteId) {
      if (!passages.some(({ noteId }) => noteId === args.noteId))
        throw validationError(
          'noteId is not indexed for this Chapter 99 heading. Repeat without noteId to obtain valid passage references.',
          { reason: 'note_not_found' },
        );
      return {
        result: {
          ...envelope,
          normalization: { charset: completed.charset, textRule: TEXT_RULE },
          ...pageChapter99Note(completed.index, args.noteId, identity, follow, envelope.notices),
        },
        notice: undefined,
      };
    }
    const result = packPage({
      ...identity,
      items: passages,
      build: (selected, page) => ({
        ...envelope,
        view: 'passages' as const,
        notices: suspensionNotices(
          envelope.notices,
          assembled.release.name,
          completed.index.context.headings.has(digits) ? [digits] : [],
          completed.index.context,
        ),
        passages: selected,
        page,
        ...(page.nextCursor && {
          nextCall: follow({ cursor: page.nextCursor, limit: args.limit }),
        }),
      }),
    });
    return { result, notice: passages.length ? undefined : NO_HEADING_PASSAGES };
  }

  private footnotes(
    row: HeadingNode,
    ancestors: readonly HeadingNode[],
    code: string,
    heading: string,
    countryCode: string | undefined,
  ): Evidence[] {
    const selected = new Map<
      string,
      { node: HeadingNode; scope: NonNullable<Evidence['sourceScope']>; columns: string[] }
    >();
    selected.set(row.nodeId, { node: row, scope: 'selected_row', columns: [] });
    for (const node of ancestors)
      selected.set(node.nodeId, { node, scope: 'ancestor', columns: [] });
    for (const entry of selected.values())
      for (const [column, resolved] of Object.entries(row.resolvedRates)) {
        if (resolved.state !== 'inherited' || resolved.sourceNodeId !== entry.node.nodeId) continue;
        entry.scope = 'inherited_rate_source';
        entry.columns.push(column);
      }
    const result: Evidence[] = [];
    for (const entry of selected.values())
      for (const footnote of entry.node.footnotes ?? []) {
        const pointers = [
          ...new Set(
            [
              ...(footnote.value ?? '').matchAll(
                /(?<![\w.])(?:99\d{2}\.\d{2}\.\d{2}|99\d{6})(?!\w|\.[\w.])/g,
              ),
            ].map((match) => normalizeCode(match[0], [8]).code),
          ),
        ];
        for (const pointer of pointers)
          result.push({
            kind: 'footnote',
            relation: 'context_only',
            role: 'mention',
            sourceCode: pointer,
            matchedCode: code,
            // An ancestor's footnote is attached to a broader row, so it matches no code level.
            ...(entry.scope !== 'ancestor' && {
              matchLevel: entry.scope === 'inherited_rate_source' ? 'rate_line' : 'exact',
            }),
            countryRelation: countryCode ? 'unknown' : 'not_requested',
            statusMention: STATUS_MENTION.test(footnote.value ?? ''),
            sourceNodeId: entry.node.nodeId,
            sourceScope: entry.scope,
            ...(entry.columns.length && { inheritedColumns: entry.columns }),
            footnote,
            followUp: {
              tool: 'usitc_get_heading',
              arguments: { code: heading, nodeId: entry.node.nodeId },
            },
          });
      }
    return result;
  }
}

const services = new WeakMap<UsitcService, AdditionalDutiesService>();
/** Reuse exactly one derived Chapter 99 index for each initialized source service. */
export function getAdditionalDutiesService(source: UsitcService): AdditionalDutiesService {
  let service = services.get(source);
  if (!service) {
    service = new AdditionalDutiesService(source);
    services.set(source, service);
  }
  return service;
}
