/**
 * @fileoverview Flat published HTS keyword and code-prefix search.
 * @module mcp-server/tools/definitions/search-hts.tool
 */
import { tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import {
  CODE_PREFIX_INPUT,
  normalizeCodePrefix,
  normalizeSearchQuery,
  QUERY_INPUT,
} from '../../../services/reference/reference-service.js';
import { pageNotice, readCursor } from '../../../services/tariffs/pagination.js';
import { TariffService } from '../../../services/tariffs/tariff-service.js';
import { getUsitcService } from '../../../services/usitc/usitc-service.js';
import { enrichmentTrailer, formatSourceData } from '../reply.js';
import {
  listEnrichment,
  metadataShape,
  pageSchema,
  paginationInputShape,
  sourceRowShape,
} from '../schemas.js';

/** Search never invents hierarchy or resolves statistical blank cells. */
export const searchHtsTool = tool('usitc_search_hts', {
  title: 'Search published HTS classifications',
  description:
    'Search published USITC descriptions or HTS identifiers. Text matches rank by distinct whole words in each description, with source order breaking ties. Identifier matches stay in source order. codePrefix filters by chapter or code before ranking and paging. Matches are flat published rows with unresolved rates; call usitc_get_heading for legal ancestry and usitc_lookup_duty_rate for base rate columns. Use usitc_browse_chapter to look up a chapter, and follow nextCursor with identical arguments for remaining matches.',
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: true },
  input: z.object({
    query: z
      .string()
      .regex(QUERY_INPUT.pattern, QUERY_INPUT.message)
      .describe(
        'Commodity text or a 4-, 6-, 8- or 10-digit HTS identifier, bare or separated consistently by dots, hyphens or single spaces. Preserve leading zeros. Other inputs, including short numbers and decimals, are keyword searches. Curly and fullwidth apostrophes, primes and backticks normalize to straight apostrophes.',
      ),
    codePrefix: z
      .string()
      .regex(CODE_PREFIX_INPUT.pattern, CODE_PREFIX_INPUT.message)
      .optional()
      .describe(
        'Keep only matches whose published number starts with this two-digit chapter or four-, six- or eight-digit code, bare or separated consistently by dots, hyphens or single spaces. Blank means omitted.',
      ),
    ...paginationInputShape(25),
  }),
  output: z.object({
    ...metadataShape,
    query: z.string().describe('Normalized query actually sent to USITC.'),
    codePrefix: z
      .string()
      .optional()
      .describe('Canonical code prefix applied before counting; absent when none was supplied.'),
    context: z
      .literal('flat_search_matches')
      .describe('Flat matches without reconstructed ancestry.'),
    rows: z
      .array(
        z
          .object({
            ...sourceRowShape,
            ratesResolved: z
              .literal(false)
              .describe('Published cells have not been resolved through ancestry.'),
          })
          .describe('One flat source match with unresolved rate cells.'),
      )
      .describe('Complete source rows selected for this page.'),
    page: pageSchema.describe('Complete matching collection and continuation.'),
  }),
  enrichment: listEnrichment,
  enrichmentTrailer,
  errors: [
    {
      reason: 'operation_deadline_exceeded',
      code: JsonRpcErrorCode.Timeout,
      when: 'The USITC operation exceeded its 45-second budget.',
      recovery: 'USITC did not answer in time. Repeat the same call.',
      retryable: true,
      thrownBy: 'service',
    },
    {
      reason: 'invalid_cursor',
      code: JsonRpcErrorCode.ValidationError,
      when: 'Cursor shape, tool or normalized arguments differ.',
      recovery: 'Repeat usitc_search_hts without cursor using the desired query.',
      thrownBy: 'service',
    },
    {
      reason: 'cursor_expired',
      code: JsonRpcErrorCode.Conflict,
      when: 'Original source snapshot or edition is unavailable.',
      recovery: 'Repeat usitc_search_hts without cursor to obtain current matches.',
      thrownBy: 'service',
    },
    {
      reason: 'release_changed',
      code: JsonRpcErrorCode.Conflict,
      when: 'Edition changed twice during source assembly.',
      recovery: 'Call usitc_list_reference with topic releases, then repeat without cursor.',
      thrownBy: 'service',
    },
  ],
  async handler(input, ctx) {
    const query = normalizeSearchQuery(input.query);
    const codePrefix = normalizeCodePrefix(input.codePrefix);
    const cursor = readCursor(input.cursor, 'usitc_search_hts', {
      query,
      ...(codePrefix && { codePrefix }),
      limit: input.limit,
    });
    const { result, notice } = await new TariffService(getUsitcService()).search(
      query,
      codePrefix,
      input.limit,
      cursor,
      ctx,
    );
    ctx.enrich.total(result.page.total);
    const message = pageNotice(notice, input.limit);
    if (message) ctx.enrich.notice(message);
    return result;
  },
  format: formatSourceData,
});
