/**
 * @fileoverview Edition-safe discovery, hierarchy, base-duty and reference research operations.
 * @module services/tariffs/tariff-service
 */
import type { Context } from '@cyanheads/mcp-ts-core';
import { conflict, validationError } from '@cyanheads/mcp-ts-core/errors';
import { suspensionNotices } from '../chapter99/chapter99-context.js';
import {
  assessCountry,
  isInputCode,
  listChapterReferences,
  listIdentifierReferences,
  listProgramReferences,
  listQuantityUnits,
  normalizeCode,
  parseSpecialCell,
} from '../reference/reference-service.js';
import {
  type EditionResult,
  type ReleaseRecord,
  type RowsSnapshot,
  releaseMetadataSchema,
} from '../usitc/types.js';
import { nodeIdRelease, type UsitcService } from '../usitc/usitc-service.js';
import {
  buildHeadingTree,
  DUTY_NODE_MISS_GUIDANCE,
  headingSections,
  resolveDutyNode,
  selectHeadingNodes,
  summarizeChapter,
} from './heading-tree.js';
import {
  digestValue,
  type PageCursor,
  packPage,
  shortDigest,
  validateCursor,
} from './pagination.js';
import { rankSearchRows } from './rank-search-rows.js';

/** Published decoder topics, without unsupported historical schedule selection. */
export type ReferenceTopic = 'identifiers' | 'spi' | 'chapters' | 'units' | 'releases';
type StaticReference =
  | ReturnType<typeof listIdentifierReferences>[number]
  | ReturnType<typeof listProgramReferences>['items'][number]
  | ReturnType<typeof listChapterReferences>['items'][number]
  | ReturnType<typeof listQuantityUnits>['items'][number];
/** Provenance shared by every record of a decoder table, stated once per page. */
type ReferenceDecoder =
  | ReturnType<typeof listChapterReferences>['decoder']
  | ReturnType<typeof listProgramReferences>['decoder']
  | ReturnType<typeof listQuantityUnits>['decoder'];
type ReleaseSnapshot = EditionResult<ReleaseRecord[]> & {
  digest: string;
  snapshotId: string;
  expiresAt: number;
};
let releases: ReleaseSnapshot | undefined;

/**
 * Zero-hit search guidance. A prefix in chapter 00 gets no browse pointer, since
 * usitc_browse_chapter takes only chapters 01–99.
 */
function emptySearchNotice(codePrefix: string | undefined): string {
  if (!codePrefix) {
    return 'No published matches were found. Broaden query or call usitc_browse_chapter for the relevant chapter; call usitc_list_reference with topic identifiers for code formats.';
  }
  const chapter = codePrefix.slice(0, 2);
  return chapter === '00'
    ? `No published matches were found under code prefix ${codePrefix}. Broaden query or remove codePrefix.`
    : `No published matches were found under code prefix ${codePrefix}. Broaden query, remove codePrefix, or call usitc_browse_chapter for chapter ${chapter}.`;
}

/** Research operations reuse the source boundary's bounded schedule snapshot store. */
export class TariffService {
  private readonly source: UsitcService;
  constructor(source: UsitcService) {
    this.source = source;
  }

  private async rows(
    kind: 'search' | 'heading' | 'chapter',
    selector: string,
    cursor: PageCursor | undefined,
    ctx: Context,
  ): Promise<RowsSnapshot> {
    if (cursor) {
      const snapshot = await this.source.getRowsSnapshot(cursor.snapshotId, ctx);
      if (kind !== 'search')
        validateCursor(cursor, {
          edition: snapshot.release.name,
          digest: snapshot.digest,
          snapshotId: snapshot.snapshotId,
        });
      return snapshot;
    }
    const result =
      kind === 'search'
        ? await this.source.search(selector, ctx)
        : kind === 'heading'
          ? await this.source.getHeading(selector, ctx)
          : await this.source.getChapter(selector, ctx);
    return { ...result.data, release: result.release, notices: result.notices };
  }

  /**
   * Filter the complete snapshot before ranking and paging. Keyword searches rank by visible
   * description words; identifier searches keep source order. Flat rows have unresolved rates
   * and omit their unusable snapshot node IDs.
   */
  async search(
    query: string,
    codePrefix: string | undefined,
    limit: number,
    cursor: PageCursor | undefined,
    ctx: Context,
  ) {
    const snapshot = await this.rows('search', query, cursor, ctx);
    const prefixDigits = codePrefix?.replaceAll('.', '');
    const filtered = snapshot.rows.filter(
      (row) => !prefixDigits || row.htsno?.replaceAll('.', '').startsWith(prefixDigits),
    );
    const matches = isInputCode(query) ? filtered : rankSearchRows(filtered, query);
    // An offset can continue an older cursor only if it still selects from the same order.
    const digest = matches.some((row, index) => row !== filtered[index])
      ? digestValue([snapshot.digest, matches.map((row) => row.sourceOrdinal)])
      : snapshot.digest;
    return {
      notice: matches.length > 0 ? undefined : emptySearchNotice(codePrefix),
      result: packPage({
        tool: 'usitc_search_hts',
        args: { query, ...(codePrefix && { codePrefix }), limit },
        edition: snapshot.release.name,
        digest,
        snapshotId: snapshot.snapshotId,
        items: matches,
        limit,
        cursor,
        build: (selected, page) => ({
          release: snapshot.release,
          source: snapshot.source,
          notices: suspensionNotices(
            snapshot.notices,
            snapshot.release.name,
            selected.map((row) => row.htsno),
          ),
          query,
          ...(codePrefix && { codePrefix }),
          context: 'flat_search_matches' as const,
          rows: selected.map(({ nodeId: _nodeId, ...row }) => ({
            ...row,
            ratesResolved: false as const,
          })),
          page,
        }),
      }),
    };
  }

  /** Reconstruct the complete heading, then select the requested numbered subtree or node. */
  async heading(
    code: string,
    nodeId: string | undefined,
    limit: number,
    cursor: PageCursor | undefined,
    ctx: Context,
  ) {
    const normalized = normalizeCode(code);
    const snapshot = await this.rows('heading', normalized.heading, cursor, ctx);
    const all = buildHeadingTree(snapshot.rows, normalized.heading);
    const scope = selectHeadingNodes(all, normalized.digits);
    let nodes = scope;
    if (nodeId) {
      const node = scope.find((item) => item.nodeId === nodeId);
      if (!node) {
        const release = nodeIdRelease(nodeId);
        if (release !== undefined && release !== snapshot.release.name)
          throw conflict('The node belongs to an expired edition.', { reason: 'cursor_expired' });
        throw validationError(
          'nodeId does not identify a node of this classification in the current source export. Repeat without nodeId to obtain current identifiers.',
          { reason: 'invalid_cursor' },
        );
      }
      nodes = [node];
    }
    const guidance =
      nodes.length === 0
        ? 'No classification matched this code in this edition. Call usitc_browse_chapter for its chapter, or usitc_search_hts with a broader code prefix.'
        : undefined;
    return {
      notice: undefined,
      result: packPage({
        tool: 'usitc_get_heading',
        args: { code: normalized.code, ...(nodeId && { nodeId }), limit },
        edition: snapshot.release.name,
        digest: snapshot.digest,
        snapshotId: snapshot.snapshotId,
        items: nodes,
        limit,
        cursor,
        build: (selected, page) => ({
          release: snapshot.release,
          source: snapshot.source,
          notices: suspensionNotices(
            snapshot.notices,
            snapshot.release.name,
            selected.map((row) => row.htsno),
          ),
          code: normalized.code,
          found: nodes.length > 0,
          ...(scope[0] && { rootId: scope[0].nodeId }),
          nodes: selected,
          sections: headingSections(snapshot.rows),
          page,
          ...(guidance && { guidance }),
        }),
      }),
    };
  }

  /** Count all distinct rate/statistical descendants before paging complete heading summaries. */
  async browse(chapter: string, limit: number, cursor: PageCursor | undefined, ctx: Context) {
    const snapshot = await this.rows('chapter', chapter, cursor, ctx);
    const headings = summarizeChapter(snapshot.rows, chapter);
    const notice =
      headings.length === 0
        ? 'No numbered headings were published in this chapter. Call usitc_list_reference with topic chapters to inspect reserved and available chapters.'
        : undefined;
    const notices =
      (chapter === '98' || chapter === '99') && headings.some((entry) => !entry.subchapter)
        ? [
            ...snapshot.notices,
            'The export provides no verified subchapter crosswalk; subchapter grouping is unavailable.',
          ]
        : snapshot.notices;
    return {
      notice,
      result: packPage({
        tool: 'usitc_browse_chapter',
        args: { chapter, limit },
        edition: snapshot.release.name,
        digest: snapshot.digest,
        snapshotId: snapshot.snapshotId,
        items: headings,
        limit,
        cursor,
        build: (selected, page) => ({
          release: snapshot.release,
          source: snapshot.source,
          notices: suspensionNotices(
            notices,
            snapshot.release.name,
            selected.map((row) => row.code),
          ),
          chapter,
          headings: selected,
          page,
        }),
      }),
    };
  }

  /** Exact statistical misses remain misses; country never selects a published column. */
  async duty(code: string, countryCode: string | undefined, ctx: Context) {
    const normalized = normalizeCode(code, [8, 10]);
    const snapshot = await this.rows('heading', normalized.heading, undefined, ctx);
    const nodes = buildHeadingTree(snapshot.rows, normalized.heading);
    const row = resolveDutyNode(nodes, normalized.digits);
    const special = row?.resolvedRates.special;
    const specialPrograms =
      special && special.state !== 'not_published'
        ? parseSpecialCell(special.text, countryCode)
        : undefined;
    const guidance = row ? undefined : DUTY_NODE_MISS_GUIDANCE;
    return {
      release: snapshot.release,
      source: snapshot.source,
      notices: suspensionNotices(snapshot.notices, snapshot.release.name, [row?.htsno]),
      code: normalized.code,
      found: row !== undefined,
      ...(row && { row }),
      ...(specialPrograms && { specialPrograms }),
      countryAssessment: assessCountry(
        specialPrograms ?? { clauses: [] },
        countryCode,
        snapshot.release.name,
      ),
      ...(row &&
        normalized.chapter !== '99' && {
          chapter99Pointers: {
            countKnown: false as const,
            followUp: {
              tool: 'usitc_check_additional_duties' as const,
              arguments: { code: normalized.code, ...(countryCode && { countryCode }) },
            },
          },
        }),
      ...(guidance && { guidance }),
    };
  }

  /** Static tables bind digest and edition without duplicating immutable reference records. */
  async reference(
    topic: ReferenceTopic,
    limit: number,
    cursor: PageCursor | undefined,
    ctx: Context,
  ) {
    if (topic === 'releases') return this.releaseReference(limit, cursor, ctx);
    const metadata = await this.source.getCurrentRelease(ctx);
    const table: { decoder?: ReferenceDecoder; items: readonly StaticReference[] } =
      topic === 'identifiers'
        ? { items: listIdentifierReferences() }
        : topic === 'spi'
          ? listProgramReferences()
          : topic === 'chapters'
            ? listChapterReferences()
            : listQuantityUnits();
    const { decoder, items } = table;
    const digest = digestValue(table);
    const result = packPage({
      tool: 'usitc_list_reference',
      args: { topic, limit },
      edition: metadata.release.name,
      digest,
      snapshotId: `reference:${topic}:${shortDigest(digest)}`,
      items,
      limit,
      cursor,
      build: (selected, page) => ({
        release: metadata.release,
        source: metadata.source,
        notices: metadata.notices,
        topic,
        ...(decoder && { decoder }),
        items: selected,
        page,
      }),
    });
    return { result, notice: undefined };
  }

  private async releaseReference(limit: number, cursor: PageCursor | undefined, ctx: Context) {
    const topic = 'releases' as const;
    let snapshot: ReleaseSnapshot;
    if (cursor) {
      const current = await this.source.getCurrentRelease(ctx);
      if (
        !releases ||
        releases.expiresAt <= Date.now() ||
        releases.release.name !== current.release.name
      ) {
        releases = undefined;
        throw conflict(
          'The saved release list expired or the edition changed. Repeat without a cursor.',
          { reason: 'cursor_expired' },
        );
      }
      snapshot = releases;
    } else {
      const metadata = await this.source.getReleases(ctx);
      const digest = digestValue(metadata.data);
      snapshot = {
        ...metadata,
        digest,
        snapshotId: `releases:${shortDigest(digest)}`,
        expiresAt: Date.now() + 15 * 60_000,
      };
      releases = snapshot;
    }
    const notice =
      snapshot.data.length === 0
        ? 'No entries were found for this topic in the published edition. Call usitc_list_reference with topic identifiers for available reference topics.'
        : undefined;
    return {
      notice,
      result: packPage({
        tool: 'usitc_list_reference',
        args: { topic, limit },
        edition: snapshot.release.name,
        digest: snapshot.digest,
        snapshotId: snapshot.snapshotId,
        items: snapshot.data,
        limit,
        cursor,
        expiresAt: snapshot.expiresAt,
        build: (selected, page) => ({
          release: snapshot.release,
          source: snapshot.source,
          notices: snapshot.notices,
          topic,
          items: selected.map((record) => ({
            kind: 'release' as const,
            ...releaseMetadataSchema.parse(record),
          })),
          page,
        }),
      }),
    };
  }
}
