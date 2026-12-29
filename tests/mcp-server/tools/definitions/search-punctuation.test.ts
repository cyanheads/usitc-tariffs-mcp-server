/** @fileoverview Ensure equivalent search spellings share a request and a continuation. */
import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { searchHtsTool as tool } from '@/mcp-server/tools/definitions/search-hts.tool.js';
import { initUsitcService } from '@/services/usitc/usitc-service.js';
import { drive, json, text } from '../../../fixtures/tool-harness.js';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllTimers();
  vi.useRealTimers();
});

it('binds pasted apostrophes to the same filtered search, order and cursor', async () => {
  const keywords: string[] = [];
  vi.stubGlobal('fetch', async (url: URL) => {
    if (url.pathname.endsWith('currentRelease')) return json({ name: 'A' });
    if (url.pathname.endsWith('releaseList')) return json([{ name: 'A' }]);
    keywords.push(url.searchParams.get('keyword')!);
    return json([
      { htsno: '6101', indent: '0', description: "Men's jackets" },
      { htsno: '6201', indent: '0', description: 'Mixed footwear' },
      { htsno: '6202', indent: '0', description: 'Women’s footwear' },
    ]);
  });
  initUsitcService();
  const query = "women's footwear";
  const args = { codePrefix: '62', limit: 1 };
  const first = await drive(runToolContract(tool, { ...args, query }));
  const expected = tool.output.parse(first.structuredContent);
  expect(expected.page.total).toBe(2);
  expect(expected.rows[0]?.htsno).toBe('6202');
  expect(expected.page.nextCursor).toBeTruthy();
  for (const mark of ['’', '‘', '′', '＇', '`']) {
    const typed = { ...args, query: ` women${mark}s footwear ` };
    const reply = await drive(runToolContract(tool, typed));
    const data = tool.output.parse(reply.structuredContent);
    expect(data.query).toBe(query);
    expect(data.rows).toEqual(expected.rows);
    expect(data.page.total).toBe(2);
    expect(text(reply)).toContain('Women’s footwear');
    const next = await drive(runToolContract(tool, { ...typed, cursor: expected.page.nextCursor }));
    expect(tool.output.parse(next.structuredContent).rows[0]?.htsno).toBe('6201');
    expect(text(next)).toContain('Mixed footwear');
  }
  expect(keywords).toEqual([query]);
  const original = 'maté lithium–ion ʼ ´';
  await drive(runToolContract(tool, { query: original }));
  expect(keywords).toEqual([query, original]);
});
