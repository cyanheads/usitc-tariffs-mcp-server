/**
 * @fileoverview Read and search whole pages of the current USITC General Notes.
 * @module mcp-server/tools/definitions/get-general-note.tool
 */
import { tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { getGeneralNote } from '../../../services/tariffs/general-note-service.js';
import { pageNotice } from '../../../services/tariffs/pagination.js';
import { getUsitcService } from '../../../services/usitc/usitc-service.js';
import { enrichmentTrailer, formatSourceData } from '../reply.js';
import { listEnrichment, metadataShape, pageSchema, paginationInputShape } from '../schemas.js';

const documents = [
  z.number().int().min(1).max(18).describe('General Note 1 through 18.'),
  z.number().int().min(25).max(36).describe('General Note 25 through 36.'),
  z
    .enum(['interpretation', 'statistical'])
    .describe('General Rules of Interpretation or General Statistical Notes.'),
] as const;

/** Read published text without inferring program eligibility or origin. */
export const getGeneralNoteTool = tool('usitc_get_general_note', {
  title: 'Read HTS General Notes and interpretation rules',
  description:
    'Read current General Notes, General Rules of Interpretation or General Statistical Notes by whole PDF page. Search with find for a country, phrase or HTS code. A match can include exclusions and does not establish eligibility. For section and chapter notes use usitc_browse_chapter with view notes.',
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: true },
  input: z.object({
    note: z
      .union([
        ...documents,
        z
          .string()
          .regex(/^\s*(?:0?[1-9]|1[0-8]|2[5-9]|3[0-6])\s*$/u)
          .transform(Number)
          .describe('Numbered General Note as text.'),
      ])
      .describe(
        'General Note 1–18 or 25–36 as a number or numeric string, interpretation for General Rules of Interpretation, or statistical for General Statistical Notes.',
      ),
    find: z
      .string()
      .optional()
      .describe(
        'Case-insensitive text across line breaks, or an HTS code such as 8507.30 to include containing ranges and broader headings. Omit or leave blank for all pages.',
      ),
    ...paginationInputShape(3),
  }),
  output: z.object({
    ...metadataShape,
    note: z.union(documents).describe('Selected note number or document.'),
    documentPages: z.number().int().describe('Total PDF pages before applying find.'),
    items: z
      .array(
        z
          .object({
            page: z.number().int().describe('One-based page in the selected PDF.'),
            text: z.string().describe('Whole extracted page in source reading order.'),
          })
          .describe('Original PDF page number and published text.'),
      )
      .describe('Selected matching pages in document order.'),
    page: pageSchema.describe('Matched page count and continuation.'),
  }),
  enrichment: listEnrichment,
  enrichmentTrailer,
  errors: [
    {
      reason: 'invalid_cursor',
      code: JsonRpcErrorCode.ValidationError,
      when: 'Cursor does not match this note, filter or limit, or its offset is out of range.',
      recovery: 'Repeat usitc_get_general_note without cursor for the desired note and filter.',
      thrownBy: 'service',
    },
    {
      reason: 'cursor_expired',
      code: JsonRpcErrorCode.Conflict,
      when: 'The cursor expired or the edition or document changed.',
      recovery: 'Repeat usitc_get_general_note without cursor for the current PDF.',
      thrownBy: 'service',
    },
    {
      reason: 'pdf_unreadable',
      code: JsonRpcErrorCode.ServiceUnavailable,
      when: 'The PDF could not be read or its title or edition did not match.',
      retryable: false,
      recovery: 'Open the source URL to inspect the published PDF.',
      thrownBy: 'service',
    },
    {
      reason: 'operation_deadline_exceeded',
      code: JsonRpcErrorCode.Timeout,
      when: 'The USITC operation exceeded its 45-second budget.',
      retryable: true,
      recovery: 'USITC did not answer in time. Repeat the same call.',
      thrownBy: 'service',
    },
  ],
  async handler(input, ctx) {
    const result = await getGeneralNote(getUsitcService(), input, ctx);
    ctx.enrich.total(result.page.total);
    const message = pageNotice(
      result.page.total === 0
        ? 'No pages matched. A miss does not rule out coverage. Repeat usitc_get_general_note without find or cursor to read the complete note.'
        : undefined,
      input.limit,
    );
    if (message) ctx.enrich.notice(message);
    return result;
  },
  format: formatSourceData,
});
