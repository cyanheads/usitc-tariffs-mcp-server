/**
 * @fileoverview Operator-supplied identity for USITC requests and edition checks.
 * @module services/usitc/user-agent
 */
import { z } from '@cyanheads/mcp-ts-core';
import { parseEnvConfig } from '@cyanheads/mcp-ts-core/config';

const config = z.object({
  userAgent: z
    .string()
    .regex(
      /^[\t\x20-\x7e\x80-\xff]+$/,
      'Use a single HTTP header value without control characters.',
    )
    .trim()
    .optional(),
});

/** Read at client setup so a blank install option leaves the runtime's User-Agent intact. */
export function usitcUserAgent(): string | undefined {
  return parseEnvConfig(config, { userAgent: 'USITC_USER_AGENT' }).userAgent;
}

/** USITC can filter by User-Agent, but the response does not identify the cause. */
export const USITC_FORBIDDEN_HINT =
  'USITC may reject the User-Agent. Check USITC_USER_AGENT in the server or script environment and restart the process after changing it.';
