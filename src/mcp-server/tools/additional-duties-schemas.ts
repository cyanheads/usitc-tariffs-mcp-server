/**
 * @fileoverview Selected Chapter 99 research views and executable evidence retrieval schemas.
 * @module mcp-server/tools/additional-duties-schemas
 */
import { z } from '@cyanheads/mcp-ts-core';
import { metadataShape, nodeFollowUpSchema, pageSchema, publishedRatesSchema } from './schemas.js';

const followUpSchema = z
  .object({
    tool: z.literal('usitc_check_additional_duties').describe('Chapter 99 research tool.'),
    arguments: z
      .object({
        code: z.string().describe('Exact base commodity code or eight-digit Chapter 99 heading.'),
        countryCode: z.string().optional().describe('Normalized optional country comparison.'),
        view: z
          .enum(['evidence', 'unmapped'])
          .optional()
          .describe('Selected evidence collection; omitted for candidates or passage retrieval.'),
        candidateCode: z.string().optional().describe('Exact candidate for evidence selection.'),
        noteId: z.string().optional().describe('Query-bound supporting passage identifier.'),
        noteCursor: z.string().optional().describe('Continuation for the same complete passage.'),
        limit: z
          .number()
          .int()
          .optional()
          .describe('Original requested page size, when needed for continuation.'),
        cursor: z
          .string()
          .optional()
          .describe('Collection continuation with identical normalized selectors.'),
      })
      .describe('Exact executable follow-up arguments.'),
  })
  .describe('Exact executable Chapter 99 evidence or passage lookup.');
const countryRelationSchema = z.enum(['named', 'unknown', 'different_country', 'not_requested']);
const evidenceSchema = z
  .object({
    kind: z
      .enum([
        'footnote',
        'explicit_list_link',
        'same_passage_mention',
        'compiler_notice',
        'heading_description',
      ])
      .describe('Published pointer or parser evidence kind.'),
    relation: z
      .enum(['inclusion_candidate', 'exclusion_or_exception', 'context_only'])
      .describe('Supported relation; never legal applicability.'),
    role: z
      .enum(['product_list', 'governing', 'qualification', 'mention'])
      .describe('Source role within the evidence chain.'),
    countryRelation: countryRelationSchema.describe(
      'Recognized country relation without dropping unknown or different-country evidence.',
    ),
    matchedCode: z
      .string()
      .optional()
      .describe(
        'Matched heading, subheading or commodity in canonical form (4, 6, 8 or 10 digits), absent for compiler context without a commodity match.',
      ),
    matchLevel: z
      .enum(['exact', 'rate_line', 'statistical_subset', 'containing_heading'])
      .optional()
      .describe(
        'Exact, verified rate line, narrower statistical reference or listed four- or six-digit prefix. Absent for compiler context without a match and ancestor footnotes outside the inherited rate source.',
      ),
    noteId: z.string().optional().describe('Complete supporting passage identifier.'),
    noteLocator: z
      .string()
      .optional()
      .describe('Legal label or explicitly ambiguous document-order locator.'),
    sourceCode: z
      .string()
      .optional()
      .describe(
        'Referenced Chapter 99 code in canonical dotted form (99NN.NN.NN), equal to its candidate code and absent when unresolved.',
      ),
    statusMention: z
      .boolean()
      .describe('Source contains status words; current legal status remains undetermined.'),
    scope: z
      .literal('unresolved')
      .optional()
      .describe('Compiler notice has no safely established commodity or heading scope.'),
    sourceNodeId: z.string().optional().describe('Footnote source row identifier.'),
    sourceScope: z
      .enum(['selected_row', 'ancestor', 'inherited_rate_source'])
      .optional()
      .describe('Distinguishes directly attached and ancestor footnotes.'),
    inheritedColumns: z
      .array(z.string())
      .optional()
      .describe('Columns whose inherited rates were published on this footnote source row.'),
    footnote: z
      .object({
        columns: z.array(z.string()).optional().describe('Exact published footnote column scope.'),
        value: z.string().optional().describe('Complete published footnote text.'),
        marker: z.string().optional().describe('Published marker.'),
        type: z.string().optional().describe('Published type.'),
      })
      .catchall(z.json())
      .optional()
      .describe('Complete source footnote, including sparse fields.'),
    followUp: z
      .union([
        followUpSchema,
        nodeFollowUpSchema.describe('Exact source-row lookup.'),
        z
          .object({
            tool: z
              .literal('usitc_get_heading')
              .describe('Read the published heading description.'),
            arguments: z
              .object({ code: z.string().describe('Eight-digit candidate code.') })
              .describe('Exact heading lookup.'),
          })
          .describe('Heading description lookup by candidate code.'),
      ])
      .describe('Retrieve the full passage or source row without guessed selectors.'),
  })
  .describe('Complete source evidence reference, without an inline note passage.');
const candidateSchema = z
  .object({
    code: z.string().describe('Merged Chapter 99 candidate number.'),
    headingResolved: z
      .boolean()
      .describe('Whether the exact candidate exists in the complete Chapter 99 export.'),
    description: z.string().optional().describe('Published description, absent when unresolved.'),
    publishedRates: publishedRatesSchema
      .optional()
      .describe('Every published rate column, without combined-duty arithmetic.'),
    evidenceCount: z.number().int().describe('Complete count of candidate evidence records.'),
    compilerNoticeCount: z
      .number()
      .int()
      .describe('Compiler-notice references within this candidate evidence.'),
    evidenceFollowUp: followUpSchema.describe('Page all evidence for this candidate.'),
    countryRelation: countryRelationSchema.describe(
      'Country prioritization while retaining every candidate.',
    ),
    countryNotice: z
      .string()
      .optional()
      .describe('Recognized different-country scope explanation.'),
    legalStatus: z.literal('not_determined').describe('No in-force status determination.'),
  })
  .describe('Merged Chapter 99 candidate retaining all published rate columns.');

/** Flat serializable output retains exactly one collection per selected view. */
export const additionalDutiesOutputSchema = z.object({
  ...metadataShape,
  normalization: z
    .object({
      charset: z.string().describe('Charset declared by the notes source response.'),
      textRule: z
        .string()
        .describe('Exact text normalization rule used for every retrievable passage.'),
    })
    .optional()
    .describe(
      'Notes decoding and normalization provenance, on the first candidates page and noteId pages; absent when notes were not searched.',
    ),
  code: z.string().describe('Canonical commodity number or Chapter 99 heading.'),
  found: z
    .boolean()
    .describe(
      'Whether the exact base number exists or the Chapter 99 heading has indexed passages.',
    ),
  view: z
    .enum(['candidates', 'evidence', 'unmapped', 'passages', 'notes'])
    .describe('Only the selected collection is included.'),
  page: pageSchema.describe('Complete selected-collection pagination.'),
  baseLine: z
    .object({
      code: z.string().describe('Exact published base number.'),
      nodeId: z.string().describe('Source-local exact base row.'),
      dutyFollowUp: z
        .object({
          tool: z.literal('usitc_lookup_duty_rate').describe('Base duty research tool.'),
          arguments: z
            .object({
              code: z.string().describe('Exact commodity number.'),
              countryCode: z.string().optional().describe('Normalized optional country.'),
            })
            .describe('Exact base duty lookup.'),
        })
        .describe('Retrieve all base duty columns separately.'),
    })
    .optional()
    .describe(
      'Base-line identification without duplicating the full source row; first candidates page only.',
    ),
  coverage: z
    .object({
      status: z
        .literal('partial')
        .describe(
          'Always partial: the supported grammar covers part of the notes, so no page, empty or not, establishes clearance from additional duties.',
        ),
      parserVersion: z
        .string()
        .optional()
        .describe('Parser grammar version, or not_run for an exact base miss.'),
      sourceDigest: z
        .string()
        .optional()
        .describe(
          'First 16 hex of the Chapter 99 notes byte digest; empty when notes were not searched.',
        ),
      supportedGrammar: z
        .array(z.string())
        .optional()
        .describe('Actually implemented grammar labels.'),
      totalNoteBlocks: z
        .number()
        .int()
        .optional()
        .describe('Complete normalized note block count.'),
      parsedListBlocks: z
        .number()
        .int()
        .optional()
        .describe('Blocks linked by supported inclusion grammar.'),
      unresolvedReferenceBlocks: z
        .number()
        .int()
        .optional()
        .describe('Commodity-mention blocks lacking supported positive links.'),
      ambiguousBlocks: z.number().int().optional().describe('Blocks with ambiguous legal labels.'),
      unmappedEvidenceCount: z
        .number()
        .int()
        .optional()
        .describe('Commodity matches without a safely linked heading.'),
      unscopedCompilerNoticeCount: z
        .number()
        .int()
        .optional()
        .describe('Unscoped compiler notices after the commodity matches in the unmapped view.'),
      unmappedFollowUp: followUpSchema
        .optional()
        .describe('Retrieve commodity matches followed by unscoped compiler notices.'),
    })
    .describe(
      'Partial coverage, never a completeness or clearance claim. The first candidates page (no cursor) carries the measured facts; every other page carries status only. Parser limitations are listed in notices.',
    ),
  notComputed: z
    .array(z.string())
    .describe('Legal, qualification and arithmetic questions not determined.'),
  guidance: z.string().optional().describe('Actionable follow-up for an exact base miss.'),
  countryHeadings: z
    .array(
      z
        .object({
          name: z.string().describe('Country or group name in published descriptions.'),
          headingCount: z
            .number()
            .int()
            .describe('Distinct eight-digit 9903 headings mentioning this complete name.'),
          followUp: z
            .object({
              tool: z.literal('usitc_search_hts').describe('Search descriptions by keyword.'),
              arguments: z
                .object({
                  query: z.string().describe('Published name to search for.'),
                  codePrefix: z.literal('9903').describe('Restrict search to the 9903 prefix.'),
                  limit: z.number().int().describe('Search page size.'),
                })
                .describe('Executable keyword search arguments.'),
            })
            .describe('Search may include other keyword matches or require pagination.'),
        })
        .describe(
          'Research pointer only. Mentions may include exceptions or terminated provisions.',
        ),
    )
    .optional()
    .describe(
      'Matching country names on the first candidates page for a found commodity with countryCode. An empty list means no reviewed spelling matched, without determining applicability.',
    ),
  countryFilter: z
    .object({
      mode: z
        .literal('retain_unknown')
        .describe('Retain every unknown and different-country candidate.'),
      countryCode: z.string().optional().describe('Requested ISO alpha-2 country.'),
      namedCount: z.number().int().describe('Candidates with supported matching country scope.'),
      unknownCount: z.number().int().describe('Candidates whose country scope is unknown.'),
      differentCountryCount: z
        .number()
        .int()
        .describe('Candidates with recognized different-country scope, retained.'),
    })
    .optional()
    .describe(
      'Prioritization by reviewed positive China or Canada scope over the full candidate collection; first candidates page only.',
    ),
  collectionTotals: z
    .object({
      candidates: z.number().int().describe('Merged candidate count.'),
      evidence: z.number().int().describe('All candidate evidence records.'),
      unmappedEvidence: z
        .number()
        .int()
        .describe('Commodity matches without a safely linked heading.'),
      unscopedCompilerNotices: z
        .number()
        .int()
        .describe(
          'Additional compiler notices without a commodity match or verified subchapter route.',
        ),
    })
    .optional()
    .describe('Complete collection totals before page selection; first candidates page only.'),
  candidateCode: z.string().optional().describe('Selected candidate in evidence view.'),
  sourceUrl: z
    .string()
    .optional()
    .describe(
      'Chapter 99 rate export URL that supplied every candidate description and published rate; on candidates pages.',
    ),
  candidates: z
    .array(candidateSchema)
    .optional()
    .describe('Selected whole candidates, without nested evidence passages.'),
  evidence: z
    .array(evidenceSchema)
    .optional()
    .describe('Selected complete evidence references for one candidate.'),
  unmappedEvidence: z
    .array(evidenceSchema)
    .optional()
    .describe(
      'Unlinked commodity matches first, followed by unscoped compiler notices. The page total spans both.',
    ),
  passages: z
    .array(
      z
        .object({
          noteId: z
            .string()
            .describe(
              'Retrieve the complete passage with the same Chapter 99 code and this noteId.',
            ),
          noteLocator: z.string().describe('Legal label or ambiguous document-order locator.'),
          locatorStatus: z
            .enum(['recognized', 'ambiguous'])
            .describe('Whether the legal label is understood.'),
          roles: z
            .array(z.enum(['governing', 'product_list', 'chapter_context', 'subchapter_context']))
            .optional()
            .describe(
              'Parsed link and navigational context roles. A passage can serve multiple roles.',
            ),
          statusMention: z
            .boolean()
            .optional()
            .describe(
              'On context passages, whether the source mentions status words. Legal status remains undetermined.',
            ),
          listCodeCount: z
            .number()
            .int()
            .optional()
            .describe('Number of codes parsed from a linked list passage.'),
        })
        .describe('Indexed source passage for the selected Chapter 99 heading.'),
    )
    .optional()
    .describe(
      'Direct mentions and link endpoints, then chapter and verified subchapter context for published headings. Each group retains source order.',
    ),
  notesPage: z
    .object({
      noteId: z.string().describe('Query-bound source passage.'),
      fragments: z
        .array(
          z
            .object({
              fragmentIndex: z.number().int().describe('Zero-based scalar-safe fragment order.'),
              fragmentCount: z
                .number()
                .int()
                .describe('Total fragments reconstructing this complete passage.'),
              text: z.string().describe('Exact normalized text slice of at most 2000 UTF-8 bytes.'),
            })
            .describe('One ordered scalar-safe source passage fragment.'),
        )
        .describe('Ordered lossless fragments; concatenate all pages.'),
      totalFragments: z.number().int().describe('Complete passage fragment count.'),
      returnedFragments: z.number().int().describe('Fragments returned on this page.'),
      context: z.string().describe('Full-fragment and governing-context retrieval requirements.'),
      nextCall: followUpSchema
        .optional()
        .describe(
          'Exact passage continuation arguments, with page.nextCursor as noteCursor; every omitted fragment remains reachable.',
        ),
    })
    .optional()
    .describe('Complete passage retrieval, without candidate arrays.'),
  nextCall: followUpSchema.optional().describe('Exact selected-collection continuation arguments.'),
});
