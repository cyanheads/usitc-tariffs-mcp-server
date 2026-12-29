/**
 * @fileoverview Default and operator-supplied identity for USITC requests and edition checks.
 * @module services/usitc/user-agent
 */
import { readFileSync } from 'node:fs';
import { z } from '@cyanheads/mcp-ts-core';
import { parseEnvConfig } from '@cyanheads/mcp-ts-core/config';

const packageSchema = z.object({ version: z.string().min(1) });
const { version } = packageSchema.parse(
  JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')),
);

/** Built-in User-Agent sent whenever USITC_USER_AGENT is unset or blank. */
export const DEFAULT_USITC_USER_AGENT = `usitc-tariffs-mcp-server/${version} (+https://github.com/cyanheads/usitc-tariffs-mcp-server)`;

const config = z.object({
  userAgent: z
    .string()
    .regex(
      /^[\t\x20-\x7e\x80-\xff]+$/,
      'Use a single HTTP header value without control characters.',
    )
    .trim()
    .default(DEFAULT_USITC_USER_AGENT),
});

/** Read at client setup; unset, blank, or unsubstituted values fall back to the built-in default. */
export function usitcUserAgent(): string {
  return parseEnvConfig(config, { userAgent: 'USITC_USER_AGENT' }).userAgent;
}

/** USITC can filter by User-Agent, but the response does not identify the cause. */
export const USITC_FORBIDDEN_HINT =
  'Clear USITC_USER_AGENT if set and restart the process to restore the built-in default (usitc-tariffs-mcp-server/{version} (+https://github.com/cyanheads/usitc-tariffs-mcp-server)). USITC can reject custom USITC_USER_AGENT values. If you already use the default, check access to hts.usitc.gov.';
