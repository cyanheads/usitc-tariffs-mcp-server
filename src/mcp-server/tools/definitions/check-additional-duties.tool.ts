/**
 * @fileoverview Partial Chapter 99 research with complete pageable evidence and source passages.
 * @module mcp-server/tools/definitions/check-additional-duties.tool
 */
import { tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { getAdditionalDutiesService } from '../../../services/chapter99/additional-duties-service.js';
import {
  CANDIDATE_CODE_INPUT,
  CODE_INPUT,
  COUNTRY_INPUT,
} from '../../../services/reference/reference-service.js';
import { pageNotice } from '../../../services/tariffs/pagination.js';
import { getUsitcService } from '../../../services/usitc/usitc-service.js';
import { additionalDutiesOutputSchema } from '../additional-duties-schemas.js';
import { enrichmentTrailer, formatSourceData } from '../reply.js';
import { listEnrichment, paginationInputShape } from '../schemas.js';

/** Empty candidates never establish absence of additional duties or current legal enforceability. */
export const checkAdditionalDutiesTool = tool('usitc_check_additional_duties', {
  title: 'Research Chapter 99 additional-duty evidence',
  description:
    'Find Chapter 99 candidates for an eight- or ten-digit commodity through notes, footnotes and heading descriptions, including four- and six-digit prefixes in note lists and explicit heading descriptions. Or open passages for an eight-digit Chapter 99 heading, including chapter and verified subchapter context. Base views are candidates, evidence with a returned candidateCode, or unmapped (commodity matches first, then unscoped compiler notices). Follow noteId and noteCursor with the same code for the complete passage. Country comparisons retain unknown and different-country evidence and offer separate name searches. Coverage is partial and empty results never establish clearance. No applicability, current legal status, exclusions, stacking or combined duties are determined.',
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: true },
  input: z.object({
    code: z
      .string()
      .regex(CODE_INPUT.pattern, CODE_INPUT.message)
      .describe(
        'Eight- or ten-digit base commodity number or eight-digit Chapter 99 heading, bare or grouped with consistent dots, hyphens or single spaces.',
      ),
    countryCode: z
      .string()
      .regex(COUNTRY_INPUT.pattern, COUNTRY_INPUT.message)
      .optional()
      .describe(
        'Assigned ISO alpha-2 country for base commodity comparison; omitted for Chapter 99 headings.',
      ),
    view: z
      .enum(['candidates', 'evidence', 'unmapped', 'passages'])
      .optional()
      .describe(
        'Defaults to candidates for a commodity or passages for a Chapter 99 heading. Evidence requires candidateCode.',
      ),
    candidateCode: z
      .string()
      .regex(CANDIDATE_CODE_INPUT.pattern, CANDIDATE_CODE_INPUT.message)
      .optional()
      .describe(
        'Returned Chapter 99 candidate, bare or grouped with consistent dots, hyphens or single spaces; only with view evidence.',
      ),
    ...paginationInputShape(10),
    noteId: z
      .string()
      .optional()
      .describe(
        'Returned passage identifier for the same code. Omit candidateCode and cursor, and use the default view for the code.',
      ),
    noteCursor: z
      .string()
      .optional()
      .describe(
        'page.nextCursor returned by a noteId page; requires the same noteId and original selectors.',
      ),
  }),
  output: additionalDutiesOutputSchema,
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
      when: 'code is neither an eight- or ten-digit base commodity nor an eight-digit Chapter 99 heading, or candidateCode is not eight digits.',
      recovery:
        'Call usitc_list_reference with topic identifiers, then retry with a supported tariff code.',
      thrownBy: 'service',
    },
    {
      reason: 'invalid_country',
      code: JsonRpcErrorCode.ValidationError,
      when: 'Country is not an assigned ISO alpha-2 value.',
      recovery: 'Use an assigned two-letter ISO country code or omit countryCode.',
      thrownBy: 'service',
    },
    {
      reason: 'invalid_selector',
      code: JsonRpcErrorCode.ValidationError,
      when: 'Evidence, passage and collection selectors cannot be combined as requested.',
      recovery:
        'Use view evidence with a base code and candidateCode. With a Chapter 99 heading, omit countryCode and candidateCode. To read a note, omit view, candidateCode and cursor and supply noteId and optional noteCursor.',
      thrownBy: 'service',
    },
    {
      reason: 'invalid_cursor',
      code: JsonRpcErrorCode.ValidationError,
      when: 'Cursor is malformed or bound to different arguments.',
      recovery:
        'Repeat usitc_check_additional_duties without cursor or noteCursor, retaining the original code, countryCode and collection selectors.',
      thrownBy: 'service',
    },
    {
      reason: 'cursor_expired',
      code: JsonRpcErrorCode.Conflict,
      when: 'Index or base snapshot expired, was evicted, or changed edition.',
      recovery:
        'Repeat usitc_check_additional_duties with the code and the original countryCode, if supplied, to obtain current candidates or passage identifiers.',
      thrownBy: 'service',
    },
    {
      reason: 'release_changed',
      code: JsonRpcErrorCode.Conflict,
      when: 'Edition changes twice during complete source assembly.',
      recovery:
        'Call usitc_list_reference with topic releases, then repeat the original tool without a cursor.',
      thrownBy: 'service',
    },
    {
      reason: 'invalid_hierarchy',
      code: JsonRpcErrorCode.InternalError,
      when: 'Complete base heading cannot establish safe ancestry.',
      recovery:
        'Call usitc_search_hts with the code to inspect published flat rows while hierarchy resolution is unavailable.',
      thrownBy: 'service',
    },
    {
      reason: 'notes_structure_changed',
      code: JsonRpcErrorCode.ServiceUnavailable,
      when: 'Required Chapter 99 structure is missing or cannot be decoded.',
      recovery:
        'Call usitc_lookup_duty_rate for published base rates and retry usitc_check_additional_duties later.',
      thrownBy: 'service',
    },
    {
      reason: 'note_not_found',
      code: JsonRpcErrorCode.ValidationError,
      when: 'Passage does not belong to this commodity or heading query, source digest or edition.',
      recovery:
        'Call usitc_check_additional_duties with the same code and countryCode, omitting noteId, noteCursor, cursor, candidateCode and view, to obtain current passage identifiers.',
      thrownBy: 'service',
    },
  ],
  async handler(input, ctx) {
    const { result, notice } = await getAdditionalDutiesService(getUsitcService()).check(
      input,
      ctx,
    );
    ctx.enrich.total(result.page.total);
    const message = pageNotice(notice, input.limit);
    if (message) ctx.enrich.notice(message);
    return result;
  },
  format: formatSourceData,
});
