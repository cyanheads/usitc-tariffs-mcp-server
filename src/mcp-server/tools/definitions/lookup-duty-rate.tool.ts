/**
 * @fileoverview Exact published base-duty lookup with uncertainty-preserving SPI decoding.
 * @module mcp-server/tools/definitions/lookup-duty-rate.tool
 */
import { tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import {
  CODE_INPUT,
  COUNTRY_INPUT,
  normalizeCountryCode,
  normalizeInputCode,
} from '../../../services/reference/reference-service.js';
import { TariffService } from '../../../services/tariffs/tariff-service.js';
import { getUsitcService } from '../../../services/usitc/usitc-service.js';
import { formatSourceData } from '../reply.js';
import {
  countryAssessmentSchema,
  headingNodeSchema,
  metadataShape,
  parsedSpecialSchema,
} from '../schemas.js';

/** All published columns remain visible; no rate selection or combined-duty arithmetic. */
export const lookupDutyRateTool = tool('usitc_lookup_duty_rate', {
  title: 'Look up published base duty columns',
  description:
    'Retrieve an eight-digit rate line or exact ten-digit statistical number with all published General, Special and Column 2 cells. An explicit eight-digit row takes precedence; an absent one resolves only through a unique ten-digit source row, retaining its identity. Multiple suffixes stay unresolved. Blank statistical cells inherit only from the matching eight-digit legal ancestor. With countryCode, report edition-matched General Note 3(b) listing; Special-program membership stays unknown. Neither comparison establishes qualification or selects a column. Follow usitc_check_additional_duties for partial Chapter 99 research. Use noteFollowUp on a decoded program to read its General Note with usitc_get_general_note. For chapter or section note references in chapters 01–98, use usitc_browse_chapter with view notes.',
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: true },
  input: z.object({
    code: z
      .string()
      .regex(CODE_INPUT.pattern, CODE_INPUT.message)
      .describe(
        'Exact eight- or ten-digit HTS identifier, bare or separated consistently by dots, hyphens or spaces at the standard boundaries.',
      ),
    countryCode: z
      .string()
      .regex(COUNTRY_INPUT.pattern, COUNTRY_INPUT.message)
      .optional()
      .describe('Assigned ISO 3166-1 alpha-2 country; comparison only, never sent upstream.'),
  }),
  output: z.object({
    ...metadataShape,
    code: z.string().describe('Canonical requested exact identifier.'),
    found: z
      .boolean()
      .describe(
        'Whether an exact source row or unique combined eight-digit relationship resolves.',
      ),
    row: headingNodeSchema
      .optional()
      .describe(
        'Original published source row with all resolved duty columns in resolvedRates, including a unique combined row when resolving an absent eight-digit number.',
      ),
    specialPrograms: parsedSpecialSchema
      .optional()
      .describe('Decoded nonblank Special cell, preserving unmatched text.'),
    countryAssessment: countryAssessmentSchema.describe(
      'Edition-pinned Column 2 listing with unresolved Special-program membership, qualification and column choice.',
    ),
    chapter99Pointers: z
      .object({
        countKnown: z
          .literal(false)
          .describe('Additional-duty candidate counts have not been computed by base lookup.'),
        followUp: z
          .object({
            tool: z
              .literal('usitc_check_additional_duties')
              .describe('Additional-duty evidence research tool.'),
            arguments: z
              .object({
                code: z.string().describe('Exact base identifier.'),
                countryCode: z.string().optional().describe('Normalized optional country.'),
              })
              .describe('Executable additional-duty research arguments.'),
          })
          .describe('Partial Chapter 99 investigation follow-up.'),
      })
      .optional()
      .describe('Research pointer for a found base commodity outside Chapter 99.'),
    guidance: z.string().optional().describe('Exact research follow-up for a successful miss.'),
  }),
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
      when: 'Identifier is a four- or six-digit code rather than an eight- or ten-digit number.',
      recovery: 'Call usitc_get_heading with a four-digit heading to inspect valid rate numbers.',
      thrownBy: 'service',
    },
    {
      reason: 'invalid_country',
      code: JsonRpcErrorCode.ValidationError,
      when: 'Two-letter country is not an assigned ISO 3166-1 alpha-2 code.',
      recovery: 'Use an assigned two-letter ISO country code or omit countryCode.',
      thrownBy: 'service',
    },
    {
      reason: 'release_changed',
      code: JsonRpcErrorCode.Conflict,
      when: 'Edition changed twice during source assembly.',
      recovery: 'Call usitc_list_reference with topic releases, then repeat the lookup.',
      thrownBy: 'service',
    },
    {
      reason: 'invalid_hierarchy',
      code: JsonRpcErrorCode.InternalError,
      when: 'Complete heading rows cannot establish safe ancestry.',
      recovery: 'Call usitc_search_hts with the code to inspect published flat cells.',
      thrownBy: 'service',
    },
  ],
  async handler(input, ctx) {
    const code = normalizeInputCode(input.code, [8, 10]).code;
    const countryCode = normalizeCountryCode(input.countryCode);
    return await new TariffService(getUsitcService()).duty(code, countryCode, ctx);
  },
  format: formatSourceData,
});
