/**
 * @fileoverview Request identity and access-denied recovery through the real USITC client.
 * @module tests/services/usitc/user-agent.test
 */
import { readFileSync } from 'node:fs';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { createMockContext, runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drive, json, text } from '../../fixtures/tool-harness.js';

const { version } = JSON.parse(
  readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'),
) as { version: string };
const expectedDefaultUserAgent = `usitc-tariffs-mcp-server/${version} (+https://github.com/cyanheads/usitc-tariffs-mcp-server)`;

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('USITC request identity', () => {
  it('sends the configured value on JSON, HTML and retry requests without changing Accept', async () => {
    vi.stubEnv('USITC_USER_AGENT', '  tariff client/1.0  ');
    const { UsitcService } = await import('@/services/usitc/usitc-service.js');
    const calls: Array<[string, string | null, string | null]> = [];
    const service = new UsitcService({
      fetch: async (url, init) => {
        const headers = new Headers(init.headers);
        calls.push([url.pathname, headers.get('User-Agent'), headers.get('Accept')]);
        if (calls.length === 1) return new Response('', { status: 503 });
        if (url.pathname.endsWith('currentRelease')) return json({ name: 'A' });
        if (url.pathname.endsWith('releaseList')) return json([{ name: 'A' }]);
        if (url.pathname.endsWith('Notes'))
          return new Response('Notes', { headers: { 'Content-Type': 'text/plain;charset=utf-8' } });
        return json([]);
      },
    });
    await drive(
      service.assemble(createMockContext(), async (session) => {
        await session.search('boots');
        await session.getHeading('6403');
        await session.getChapter99Source();
        await session.getNotesDocument('section', '64');
      }),
    );
    expect(calls.map(([endpoint]) => endpoint)).toEqual([
      '/reststop/currentRelease',
      '/reststop/currentRelease',
      '/reststop/releaseList',
      '/reststop/search',
      '/reststop/exportList',
      '/reststop/getChapterNotes',
      '/reststop/getSectionNotes',
      '/reststop/currentRelease',
    ]);
    for (const [endpoint, userAgent, accept] of calls) {
      expect(userAgent).toBe('tariff client/1.0');
      expect(accept).toBe(
        endpoint.endsWith('Notes') ? 'text/plain, text/html' : 'application/json',
      );
    }
  });

  it.each(['bad\r\nextra: value', 'bad\u0001header', 'bad🚫'])(
    'rejects an invalid HTTP header at startup without printing it (%#)',
    async (value) => {
      vi.stubEnv('USITC_USER_AGENT', value);
      const { initUsitcService } = await import('@/services/usitc/usitc-service.js');
      expect(initUsitcService).toThrow(
        expect.objectContaining({
          code: JsonRpcErrorCode.ConfigurationError,
          message: expect.stringContaining('USITC_USER_AGENT'),
        }),
      );
      expect(initUsitcService).not.toThrow(/bad/);
    },
  );

  it.each([undefined, '', ' \t ', `\${user_config.user_agent}`, `  \${user_config.user_agent}  `])(
    'sends the built-in default User-Agent on JSON, HTML and retry requests for %j',
    async (value) => {
      vi.stubEnv('USITC_USER_AGENT', value);
      const { DEFAULT_USITC_USER_AGENT, usitcUserAgent } = await import(
        '@/services/usitc/user-agent.js'
      );
      expect(DEFAULT_USITC_USER_AGENT).toBe(expectedDefaultUserAgent);
      expect(usitcUserAgent()).toBe(expectedDefaultUserAgent);
      const { UsitcService } = await import('@/services/usitc/usitc-service.js');
      const calls: Array<[string, string | null, string | null]> = [];
      const service = new UsitcService({
        fetch: async (url, init) => {
          const headers = new Headers(init.headers);
          calls.push([url.pathname, headers.get('User-Agent'), headers.get('Accept')]);
          if (calls.length === 1) return new Response('', { status: 503 });
          if (url.pathname.endsWith('currentRelease')) return json({ name: 'A' });
          if (url.pathname.endsWith('releaseList')) return json([{ name: 'A' }]);
          if (url.pathname.endsWith('Notes'))
            return new Response('Notes', {
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            });
          return json([]);
        },
      });
      await drive(
        service.assemble(createMockContext(), async (session) => {
          await session.search('boots');
          await session.getChapter99Source();
        }),
      );
      expect(calls.length).toBeGreaterThan(0);
      for (const [endpoint, userAgent, accept] of calls) {
        expect(userAgent).toBe(expectedDefaultUserAgent);
        expect(accept).toBe(
          endpoint.endsWith('Notes') ? 'text/plain, text/html' : 'application/json',
        );
      }
    },
  );

  it.each([
    [402, 'client/1.0'],
    [403, 'client/1.0'],
    [403, undefined],
  ])(
    'keeps HTTP %i non-retryable and omits the rejected request value (env=%j)',
    async (status, configured) => {
      vi.stubEnv('USITC_USER_AGENT', configured);
      const fetch = vi.fn(async () => new Response('private upstream body', { status }));
      vi.stubGlobal('fetch', fetch);
      const { initUsitcService } = await import('@/services/usitc/usitc-service.js');
      initUsitcService();
      const { searchHtsTool } = await import('@/mcp-server/tools/definitions/search-hts.tool.js');
      const reply = await drive(runToolContract(searchHtsTool, { query: 'boots' }));
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(reply.isError).toBe(true);
      expect(reply.structuredContent).toMatchObject({
        error: { code: JsonRpcErrorCode.Forbidden, data: { status, retryable: false } },
      });
      expect(text(reply)).toContain(`HTTP ${status}`);
      expect(JSON.stringify(reply)).not.toMatch(/client\/1\.0|private upstream body/);
      expect(JSON.stringify(reply)).not.toContain(expectedDefaultUserAgent);
      if (status === 403) {
        expect(reply.structuredContent).toMatchObject({
          error: { data: { recovery: { hint: expect.stringMatching(/^Clear USITC_USER_AGENT/) } } },
        });
        expect(text(reply)).not.toContain('example.com');
        expect(reply.structuredContent).toMatchObject({
          error: {
            data: {
              recovery: {
                hint: expect.stringMatching(
                  /usitc-tariffs-mcp-server\/\{version\}.*USITC_USER_AGENT/,
                ),
              },
            },
          },
        });
        expect(text(reply)).toContain('USITC_USER_AGENT');
        expect(text(reply)).toContain('usitc-tariffs-mcp-server/{version}');
      } else expect(JSON.stringify(reply)).not.toContain('USITC_USER_AGENT');
    },
  );
});
