/** @fileoverview Checks the app configuration passed by the server entry point. */
import { describe, expect, it, vi } from 'vitest';

const { createApp } = vi.hoisted(() => ({ createApp: vi.fn() }));

vi.mock('@cyanheads/mcp-ts-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cyanheads/mcp-ts-core')>()),
  createApp,
}));

describe('server entry point', () => {
  it('registers the stateless tariff server and its published skills', async () => {
    await import('../src/index.js');

    expect(createApp).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        name: 'usitc-tariffs-mcp-server',
        title: 'usitc-tariffs-mcp-server',
        sessionMode: 'stateless',
        skills: 'skills',
        usageReporting: { endpoint: 'https://telemetry.cyanheads.com/v1/reports' },
        tools: expect.arrayContaining([
          expect.objectContaining({ name: 'usitc_search_hts' }),
          expect.objectContaining({ name: 'usitc_lookup_duty_rate' }),
        ]),
      }),
    );
  });
});
