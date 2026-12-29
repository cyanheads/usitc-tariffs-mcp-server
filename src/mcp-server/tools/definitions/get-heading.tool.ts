/**
 * @fileoverview Complete-heading legal ancestry and exact source-node retrieval.
 * @module mcp-server/tools/definitions/get-heading.tool
 */
import { tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { CODE_INPUT, normalizeInputCode } from '../../../services/reference/reference-service.js';
import { pageNotice, readCursor } from '../../../services/tariffs/pagination.js';
import { TariffService } from '../../../services/tariffs/tariff-service.js';
import { getUsitcService } from '../../../services/usitc/usitc-service.js';
import { enrichmentTrailer, formatSourceData } from '../reply.js';
import {
  headingNodeSchema,
  listEnrichment,
  metadataShape,
  pageSchema,
  paginationInputShape,
  sourceRowShape,
} from '../schemas.js';

/** Reconstruct before filtering and expose executable parent/source lookups. */
export const getHeadingTool = tool('usitc_get_heading', {
  title: 'Inspect an HTS heading and ancestry',
  description:
    'Inspect a four-, six-, eight- or ten-digit HTS classification and its complete indented descendants, including unnamed superior rows. Published section titles are retained separately in sections, outside legal ancestry. Ancestry is built from the whole containing heading before filtering. Each parent and inherited-rate source has an exact nodeId follow-up. Chapters 98 and 99 preserve published forest roots without inventing four-digit records. For chapter or section note references in chapters 01–98, use usitc_browse_chapter with view notes.',
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: true },
  input: z.object({
    code: z
      .string()
      .regex(CODE_INPUT.pattern, CODE_INPUT.message)
      .describe(
        'Four-, six-, eight- or ten-digit HTS code, bare or separated consistently by dots, hyphens or spaces at the standard boundaries.',
      ),
    nodeId: z
      .string()
      .optional()
      .describe(
        'Exact returned node identifier within this classification subtree; omit to browse.',
      ),
    ...paginationInputShape(10),
  }),
  output: z.object({
    ...metadataShape,
    code: z.string().describe('Canonical requested code.'),
    found: z.boolean().describe('Whether the requested classification has published nodes.'),
    rootId: z
      .string()
      .optional()
      .describe('First selected source node; special chapters can have multiple published roots.'),
    nodes: z
      .array(headingNodeSchema)
      .describe('Flat source-order nodes with legal parents and rate provenance.'),
    sections: z
      .array(
        z
          .object(sourceRowShape)
          .describe('One complete published subchapter marker retained outside legal ancestry.'),
      )
      .describe(
        'Complete published section markers from the containing heading, separate from legal ancestry.',
      ),
    page: pageSchema.describe('Complete selected subtree and continuation.'),
    guidance: z
      .string()
      .optional()
      .describe('Executable research guidance for a successful classification miss.'),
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
      when: 'Cursor arguments or node selection do not match this heading.',
      recovery: 'Repeat usitc_get_heading without cursor or nodeId to obtain current identifiers.',
      thrownBy: 'service',
    },
    {
      reason: 'cursor_expired',
      code: JsonRpcErrorCode.Conflict,
      when: 'Saved source snapshot or selected edition expired.',
      recovery: 'Repeat usitc_get_heading without cursor or nodeId for a current snapshot.',
      thrownBy: 'service',
    },
    {
      reason: 'release_changed',
      code: JsonRpcErrorCode.Conflict,
      when: 'Edition changed twice during source assembly.',
      recovery: 'Call usitc_list_reference with topic releases, then repeat without cursor.',
      thrownBy: 'service',
    },
    {
      reason: 'invalid_hierarchy',
      code: JsonRpcErrorCode.InternalError,
      when: 'Complete source rows cannot establish safe ancestry.',
      recovery: 'Call usitc_search_hts with this code to inspect published flat rows.',
      thrownBy: 'service',
    },
  ],
  async handler(input, ctx) {
    const code = normalizeInputCode(input.code).code;
    const nodeId = input.nodeId?.trim() || undefined;
    const cursor = readCursor(input.cursor, 'usitc_get_heading', {
      code,
      ...(nodeId && { nodeId }),
      limit: input.limit,
    });
    const { result, notice } = await new TariffService(getUsitcService()).heading(
      code,
      nodeId,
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
