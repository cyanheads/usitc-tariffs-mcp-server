/**
 * @fileoverview Verify the public source URL on failed PDF transfers.
 * @module tests/mcp-server/tools/definitions/pdf-errors
 */
import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { getGeneralNoteTool } from '@/mcp-server/tools/definitions/get-general-note.tool.js';
import { listReferenceTool } from '@/mcp-server/tools/definitions/list-reference.tool.js';
import { searchHtsTool } from '@/mcp-server/tools/definitions/search-hts.tool.js';
import { disposeUsitcService, initUsitcService } from '@/services/usitc/usitc-service.js';
import { drive, json, text } from '../../../fixtures/tool-harness.js';

beforeAll(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.unstubAllGlobals();
});
afterAll(() => {
  disposeUsitcService();
  vi.useRealTimers();
});

function refuse(endpoint: string, status: number) {
  const release = { name: '2026HTSRev24' };
  vi.stubGlobal('fetch', async (url: URL, init: RequestInit) => {
    expect(url.origin).toBe('https://hts.usitc.gov');
    expect(init.redirect).toBe('manual');
    if (url.pathname.endsWith(endpoint))
      return new Response(null, { status, headers: { Location: 'https://example.org/other' } });
    return json(url.pathname.endsWith('releaseList') ? [release] : release);
  });
  initUsitcService();
}

it('keeps file URLs off failed metadata and keyword requests', async () => {
  refuse('currentRelease', 403);
  const metadata = await drive(runToolContract(getGeneralNoteTool, { note: 33 }));
  refuse('search', 404);
  const search = await drive(runToolContract(searchHtsTool, { query: 'yarn' }));
  for (const reply of [metadata, search]) {
    expect(reply.isError).toBe(true);
    expect(text(reply)).toContain('USITC returned HTTP');
    expect(JSON.stringify(reply)).not.toContain('/reststop/file');
  }
});

it.each([403, 404, 302])('identifies the requested PDF on HTTP %i', async (status) => {
  refuse('file', status);
  const note = await drive(runToolContract(getGeneralNoteTool, { note: 33 }));
  const changes = await drive(runToolContract(listReferenceTool, { topic: 'changes' }));
  for (const [reply, filename] of [
    [note, 'General+Note+33'],
    [changes, 'Change+Record'],
  ] as const) {
    const sourceUrl = `https://hts.usitc.gov/reststop/file?release=2026HTSRev24&filename=${filename}`;
    expect(reply.isError).toBe(true);
    expect(reply.structuredContent).toMatchObject({
      error: { data: { status, sourceUrl, retryable: false } },
    });
    expect(JSON.stringify(reply)).not.toContain('example.org');
    expect(text(reply)).toContain(sourceUrl);
    if (status === 403) expect(text(reply)).toContain('Clear USITC_USER_AGENT');
  }
});
