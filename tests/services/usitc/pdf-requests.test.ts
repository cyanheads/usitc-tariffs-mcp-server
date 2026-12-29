/** @fileoverview Exercise the USITC binary boundary without contacting the publisher. */
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { createMockContext } from '@cyanheads/mcp-ts-core/testing';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { drive, json } from '../../fixtures/tool-harness.js';

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

async function fixture() {
  const { UsitcService } = await import('@/services/usitc/usitc-service.js');
  const urls: string[] = [];
  const service = new UsitcService({
    fetch: async (url, init) => {
      urls.push(url.href);
      if (url.pathname.endsWith('currentRelease')) return json({ name: '2026HTSRev24' });
      if (url.pathname.endsWith('releaseList'))
        return json([{ name: '2025HTSBasic' }, { name: '2026HTSRev24' }]);
      expect(new Headers(init.headers).get('Accept')).toContain('application/pdf');
      return new Response('<html>not a PDF</html>');
    },
  });
  return { service, urls };
}

it('rejects invented editions before any file request', async () => {
  const { service, urls } = await fixture();
  await expect(
    drive(service.getPdf('Change Record', 'missing', createMockContext(), async () => [])),
  ).rejects.toMatchObject({
    code: JsonRpcErrorCode.ValidationError,
    data: { reason: 'invalid_edition' },
  });
  expect(urls.some((url) => url.includes('/file?'))).toBe(false);
});

it.each([
  ['Change Record', '2025HTSBasic', '2025HTSBasic'],
  ['Change Record', undefined, '2026HTSRev24'],
  ['General Note 4', undefined, '2026HTSRev24'],
] as const)(
  'distinguishes an HTML response from an empty %s (%s)',
  async (name, edition, resolved) => {
    const { service, urls } = await fixture();
    const parse = vi.fn(async () => []);
    const url =
      'https://hts.usitc.gov/reststop/file?' +
      new URLSearchParams({ release: resolved, filename: name });
    await expect(
      drive(service.getPdf(name, edition, createMockContext(), parse)),
    ).rejects.toMatchObject({
      code: JsonRpcErrorCode.ServiceUnavailable,
      message: expect.stringContaining(url),
      data: { reason: 'pdf_unreadable', retryable: false },
    });
    expect(urls.at(-1)).toBe(url);
    expect(parse).not.toHaveBeenCalled();
  },
);
