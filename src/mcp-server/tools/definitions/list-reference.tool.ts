/**
 * @fileoverview HTS decoder tables, published editions and their Change Records.
 * @module mcp-server/tools/definitions/list-reference.tool
 */
import { tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { listChanges } from '../../../services/reference/list-changes.js';
import { pageNotice, readCursor } from '../../../services/tariffs/pagination.js';
import { TariffService } from '../../../services/tariffs/tariff-service.js';
import { releaseMetadataSchema } from '../../../services/usitc/types.js';
import { getUsitcService } from '../../../services/usitc/usitc-service.js';
import { enrichmentTrailer, formatSourceData } from '../reply.js';
import { listEnrichment, metadataShape, pageSchema, paginationInputShape } from '../schemas.js';

const referenceItemSchema = z
  .union([
    z
      .object({
        kind: z.literal('identifier').describe('Identifier explanation.'),
        name: z.string().describe('Identifier kind.'),
        digits: z.number().int().describe('Digit count.'),
        format: z.string().describe('Conventional dotted format.'),
        meaning: z.string().describe('Hierarchy, inheritance or evidence semantics.'),
      })
      .describe('One accepted tariff identifier format.'),
    z
      .object({
        kind: z.literal('program').describe('Reviewed program symbol record.'),
        symbol: z.string().describe('Exact SPI, preserving suffix punctuation.'),
        name: z.string().describe('Reviewed program name.'),
        countryListCoverage: z
          .literal('unknown')
          .describe('Country membership has not been independently verified.'),
      })
      .describe('One edition-pinned program symbol; the page decoder carries its provenance.'),
    z
      .object({
        kind: z.literal('chapter').describe('Published application navigation label.'),
        chapter: z.string().describe('Two-digit chapter number.'),
        label: z.string().describe('Published chapter title.'),
        section: z.string().describe('Published section identifier.'),
        sectionLabel: z.string().describe('Published section title.'),
        reserved: z.boolean().describe('Whether this chapter is reserved.'),
      })
      .describe('One published chapter and its section navigation labels.'),
    z
      .object({
        kind: z.literal('unit').describe('Published quantity-unit abbreviation.'),
        symbol: z.string().describe('Exact abbreviation, preserving exponents.'),
        meaning: z.string().describe('Published unit meaning.'),
        citations: z
          .array(z.string())
          .describe(
            'Published tables defining this whole symbol; match citations to decoder.sources.',
          ),
      })
      .describe(
        'One edition-pinned published quantity unit; the page decoder carries its provenance.',
      ),
    z
      .strictObject({
        kind: z
          .literal('release')
          .describe('Published edition record; no historical tariff lookup promise.'),
        ...releaseMetadataSchema.shape,
      })
      .describe('Published edition metadata from source.scheduleUrl.'),
    z
      .object({
        kind: z.literal('change').describe('One row of the selected Change Record.'),
        item: z.string().describe('Published item changed, including references to notes.'),
        nature: z.string().describe('Nature of change as published.'),
        effectiveDate: z.string().describe('Published effective date or marker such as N/A.'),
        source: z.string().describe('Authority or other value in the Source column.'),
        revision: z
          .string()
          .optional()
          .describe('Published Edition cell when the record has that column.'),
      })
      .describe('A published change, in document order including repeated items.'),
  ])
  .describe('One record from the selected reference topic.');
const reviewedSource = {
  sourceEdition: z.string().describe('Verification edition of this decoder table.'),
  citation: z
    .string()
    .describe('Official General Note 3 citation; units also identify every source in sources.'),
  sourceUrl: z.string().describe('Edition-pinned General Note 3 PDF.'),
};

const decoderSchema = z.union([
  z
    .object({
      sourceUrl: z.string().describe('Label source URL.'),
      capturedAt: z.string().describe('Date the navigation labels were captured.'),
      labelSource: z
        .literal('published_application_navigation')
        .describe('Label extraction provenance.'),
      scheduleUrl: z.string().describe('Official tariff schedule.'),
    })
    .describe('Navigation labels for chapters and sections.'),
  z
    .object({
      ...reviewedSource,
      conditionality: z.string().describe('Legal qualification conditions for every program.'),
      qualificationNotice: z
        .string()
        .describe('Program qualification remains unresolved for every symbol.'),
    })
    .describe('Special Program Indicator provenance and qualification limits.'),
  z
    .object({
      ...reviewedSource,
      sources: z
        .array(
          z
            .object({
              citation: z.string().describe('Published note defining the cited symbols.'),
              sourceEdition: z.string().describe('Reviewed edition of this note.'),
              sourceUrl: z.string().describe('Official PDF for the reviewed edition.'),
              verifiedEditions: z
                .array(z.string())
                .describe(
                  'Other editions checked against that note; equivalence is unknown for unlisted editions.',
                ),
            })
            .describe('One independently verified source for quantity symbols.'),
        )
        .describe('Sources cited by whole-symbol unit records.'),
    })
    .describe('Quantity-unit provenance.'),
]);

const topic = z.enum(['identifiers', 'spi', 'chapters', 'units', 'releases', 'changes']);

/** Decode terms without presenting the bundled SPI table as current country eligibility. */
export const listReferenceTool = tool('usitc_list_reference', {
  title: 'Decode HTS references and published editions',
  description:
    'List identifier formats, edition-pinned Special Program Indicators, chapter and section labels, quantity units, published releases or the legal and statistical changes in an edition’s Change Record. Program names do not establish country membership. Use releases to find an edition name for changes. Historical tariff lookup is unavailable. Follow nextCursor for all entries.',
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: true },
  input: z.object({
    topic: topic.describe('Reference table to retrieve. Only changes accepts edition.'),
    edition: z
      .string()
      .optional()
      .describe(
        'For changes only, the exact name from releases, e.g. 2025HTSBasic. Omit for the current edition.',
      ),
    ...paginationInputShape(25),
  }),
  output: z.object({
    ...metadataShape,
    topic: topic.describe('Requested reference topic.'),
    decoder: decoderSchema
      .optional()
      .describe(
        'Page provenance for chapters, spi and units. Omitted for identifiers, releases and changes.',
      ),
    items: z
      .array(referenceItemSchema)
      .describe('Complete topic-specific records selected for this page.'),
    page: pageSchema.describe('Complete reference count and continuation.'),
  }),
  enrichment: listEnrichment,
  enrichmentTrailer,
  errors: [
    {
      reason: 'invalid_edition',
      code: JsonRpcErrorCode.ValidationError,
      when: 'Edition is not a published release name or was supplied for a topic other than changes.',
      recovery:
        'Omit edition or use topic changes with a name from usitc_list_reference topic releases.',
      thrownBy: 'service',
    },
    {
      reason: 'pdf_unreadable',
      code: JsonRpcErrorCode.ServiceUnavailable,
      when: 'The Change Record is unreadable, incomplete or for another edition.',
      recovery: 'Open the source URL to inspect the published Change Record.',
      retryable: false,
      thrownBy: 'service',
    },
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
      when: 'Cursor tool, topic or normalized arguments differ.',
      recovery: 'Repeat usitc_list_reference without cursor for the desired topic.',
      thrownBy: 'service',
    },
    {
      reason: 'cursor_expired',
      code: JsonRpcErrorCode.Conflict,
      when: 'The edition, Change Record or decoder changed, or the release snapshot expired.',
      recovery: 'Repeat usitc_list_reference without cursor to obtain current reference entries.',
      thrownBy: 'service',
    },
    {
      reason: 'release_changed',
      code: JsonRpcErrorCode.Conflict,
      when: 'Edition changed twice during source assembly.',
      recovery: 'Repeat usitc_list_reference with topic releases and no cursor later.',
      thrownBy: 'service',
    },
  ],
  async handler(input, ctx) {
    const edition = input.edition?.trim() || undefined;
    if (edition && input.topic !== 'changes')
      throw ctx.fail('invalid_edition', 'Only topic changes accepts edition.');
    const { topic, limit } = input;
    const source = getUsitcService();
    const { result, notice } =
      topic === 'changes'
        ? await listChanges(source, edition, limit, input.cursor, ctx)
        : await new TariffService(source).reference(
            topic,
            limit,
            readCursor(input.cursor, 'usitc_list_reference', { topic, limit }),
            ctx,
          );
    ctx.enrich.total(result.page.total);
    const message = pageNotice(notice, input.limit);
    if (message) ctx.enrich.notice(message);
    return result;
  },
  format: formatSourceData,
});
