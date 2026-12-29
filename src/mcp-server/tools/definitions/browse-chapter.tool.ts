/**
 * @fileoverview Published chapter headings and section and chapter notes.
 * @module mcp-server/tools/definitions/browse-chapter.tool
 */
import { tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { CHAPTER_INPUT, normalizeChapter } from '../../../services/reference/reference-service.js';
import { browseChapterNotes } from '../../../services/tariffs/chapter-notes-service.js';
import { pageNotice, readCursor } from '../../../services/tariffs/pagination.js';
import { TariffService } from '../../../services/tariffs/tariff-service.js';
import { getUsitcService } from '../../../services/usitc/usitc-service.js';
import { enrichmentTrailer, formatSourceData } from '../reply.js';
import { listEnrichment, metadataShape, pageSchema, paginationInputShape } from '../schemas.js';

/** Counts are computed from the complete chapter, including its final statistical suffix. */
export const browseChapterTool = tool('usitc_browse_chapter', {
  title: 'Browse published HTS chapter headings or notes',
  description:
    'Browse numbered headings with complete distinct eight-digit rate-line relationships and independent ten-digit statistical counts. A unique combined ten-digit source row can establish an absent eight-digit relationship. Published subchapter titles group following headings when present. Chapters 98 and 99 expose actual published entries without synthetic four-digit headings; grouping is unavailable without sourced markers. Use the notes view for published section and chapter notes in chapters 01–98. Reserved chapters can return a successful empty collection.',
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: true },
  input: z.object({
    chapter: z
      .string()
      .regex(CHAPTER_INPUT.pattern, CHAPTER_INPUT.message)
      .describe('Chapter 01–99, accepting one or two digits.'),
    view: z
      .enum(['headings', 'notes'])
      .default('headings')
      .describe('Headings and descendant counts, or complete published note passages.'),
    ...paginationInputShape(25),
  }),
  output: z.object({
    ...metadataShape,
    chapter: z.string().describe('Normalized two-digit chapter.'),
    headings: z
      .array(
        z
          .object({
            code: z.string().describe('Published heading or special-chapter numbered entry.'),
            description: z.string().describe('Complete published description.'),
            rateLineCount: z
              .number()
              .int()
              .describe(
                'Distinct verified eight-digit relationships, including unique combined rows, in this published subtree.',
              ),
            statisticalLineCount: z
              .number()
              .int()
              .describe('Distinct ten-digit rows in this published subtree.'),
            subchapter: z
              .string()
              .optional()
              .describe('Published subchapter locator only when independently established.'),
          })
          .describe('One numbered entry with complete descendant counts.'),
      )
      .optional()
      .describe('Headings view only. Source-order numbered entries.'),
    view: z.literal('notes').optional().describe('Present on notes responses.'),
    documents: z
      .array(
        z
          .object({
            document: z.enum(['section', 'chapter']).describe('Published document kind.'),
            title: z.string().describe('Verified document title.'),
            sourceUrl: z.string().describe('Exact USITC notes document URL.'),
            retrievedAt: z.string().describe('UTC time when the notes document was retrieved.'),
          })
          .describe('Verified source for the associated passages.'),
      )
      .optional()
      .describe(
        'Notes view only. Sources in order, including verified documents with no passages.',
      ),
    notes: z
      .array(
        z
          .object({
            document: z
              .enum(['section', 'chapter'])
              .describe('Kind of source listed in documents.'),
            group: z
              .string()
              .optional()
              .describe('Complete published note group label when present.'),
            subchapter: z
              .string()
              .optional()
              .describe('Published subchapter identifier when present.'),
            noteNumber: z.string().optional().describe('Published note number when present.'),
            text: z
              .string()
              .describe('Complete passage text with its nested subdivisions and tables.'),
          })
          .describe('Complete note passage and its published locator.'),
      )
      .optional()
      .describe('Notes view only. Whole passages in source order.'),
    page: pageSchema.describe('Complete collection and continuation for the requested view.'),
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
      reason: 'invalid_code',
      code: JsonRpcErrorCode.ValidationError,
      when: 'Chapter is 0 or 00, outside 01–99.',
      recovery: 'Call usitc_list_reference with topic chapters and use one chapter number.',
      thrownBy: 'service',
    },
    {
      reason: 'invalid_cursor',
      code: JsonRpcErrorCode.ValidationError,
      when: 'Cursor tool, chapter, view or limit differs, or the offset is outside the collection.',
      recovery: 'Repeat usitc_browse_chapter without cursor for the desired chapter.',
      thrownBy: 'service',
    },
    {
      reason: 'cursor_expired',
      code: JsonRpcErrorCode.Conflict,
      when: 'Original chapter snapshot or edition is unavailable.',
      recovery: 'Repeat usitc_browse_chapter without cursor to obtain the current collection.',
      thrownBy: 'service',
    },
    {
      reason: 'chapter99_notes_route',
      code: JsonRpcErrorCode.ValidationError,
      when: 'The notes view was requested for Chapter 99.',
      recovery:
        'Call usitc_check_additional_duties with an eight-digit Chapter 99 heading or a base commodity code, then follow a returned noteId.',
    },
    {
      reason: 'notes_structure_changed',
      code: JsonRpcErrorCode.ServiceUnavailable,
      when: 'A notes document has an unexpected identity, charset or HTML structure.',
      recovery: 'Consult the official USITC Harmonized Tariff Schedule for the relevant document.',
      retryable: false,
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
      recovery: 'Call usitc_search_hts with a code prefix to inspect flat source rows.',
      thrownBy: 'service',
    },
  ],
  async handler(input, ctx) {
    const chapter = normalizeChapter(input.chapter);
    if (input.view === 'notes' && chapter === '99')
      throw ctx.fail(
        'chapter99_notes_route',
        'Chapter 99 notes are served through additional-duty evidence.',
      );
    const args = { chapter, limit: input.limit, ...(input.view === 'notes' && { view: 'notes' }) };
    const cursor = readCursor(input.cursor, 'usitc_browse_chapter', args);
    const source = getUsitcService();
    const { result, notice } =
      input.view === 'notes'
        ? await browseChapterNotes(source, chapter, input.limit, cursor, ctx)
        : await new TariffService(source).browse(chapter, input.limit, cursor, ctx);
    ctx.enrich.total(result.page.total);
    const message = pageNotice(notice, input.limit);
    if (message) ctx.enrich.notice(message);
    return result;
  },
  format: formatSourceData,
});
