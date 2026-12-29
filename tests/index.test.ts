/** @fileoverview Checks the app configuration passed by the server entry point. */
import { describe, expect, it, vi } from 'vitest';

const registrations: unknown[][] = [];

vi.mock('@cyanheads/mcp-ts-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cyanheads/mcp-ts-core')>()),
  createApp: (...args: unknown[]) => registrations.push(args),
}));

await import('../src/index.js');

describe('server entry point', () => {
  it('registers the stateless tariff server and its published skills exactly once', () => {
    expect(registrations).toEqual([
      [
        expect.objectContaining({
          name: 'usitc-tariffs-mcp-server',
          title: 'usitc-tariffs-mcp-server',
          sessionMode: 'stateless',
          skills: 'skills',
          usageReporting: { endpoint: 'https://telemetry.cyanheads.com/v1/reports' },
          tools: expect.arrayContaining([
            expect.objectContaining({ name: 'usitc_search_hts' }),
            expect.objectContaining({ name: 'usitc_lookup_duty_rate' }),
            expect.objectContaining({ name: 'usitc_get_general_note' }),
          ]),
        }),
      ],
    ]);
  });
});
