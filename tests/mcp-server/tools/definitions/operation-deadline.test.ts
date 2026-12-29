/** @fileoverview Exercise deadline recovery on every endpoint, including both PDF paths. */
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { browseChapterTool } from '@/mcp-server/tools/definitions/browse-chapter.tool.js';
import { checkAdditionalDutiesTool } from '@/mcp-server/tools/definitions/check-additional-duties.tool.js';
import { getGeneralNoteTool } from '@/mcp-server/tools/definitions/get-general-note.tool.js';
import { getHeadingTool } from '@/mcp-server/tools/definitions/get-heading.tool.js';
import { listReferenceTool } from '@/mcp-server/tools/definitions/list-reference.tool.js';
import { lookupDutyRateTool } from '@/mcp-server/tools/definitions/lookup-duty-rate.tool.js';
import { searchHtsTool } from '@/mcp-server/tools/definitions/search-hts.tool.js';
import { initUsitcService } from '@/services/usitc/usitc-service.js';
import { drive, text } from '../../../fixtures/tool-harness.js';

// Keep the process-wide pacer's clock monotonic across calls.
beforeAll(() => {
  vi.useFakeTimers();
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async (_: URL, { signal }: { signal: AbortSignal }) =>
        new Promise<Response>((_, reject) => {
          signal.throwIfAborted();
          signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        }),
    ),
  );
  initUsitcService();
});
afterAll(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each([
  ['browse', () => runToolContract(browseChapterTool, { chapter: '85' })],
  ['candidates', () => runToolContract(checkAdditionalDutiesTool, { code: '8507.60.00' })],
  ['note', () => runToolContract(getGeneralNoteTool, { note: 11 })],
  ['heading', () => runToolContract(getHeadingTool, { code: '8507' })],
  [
    'changes',
    () => runToolContract(listReferenceTool, { topic: 'changes', edition: '2025HTSBasic' }),
  ],
  ['lookup', () => runToolContract(lookupDutyRateTool, { code: '8507.60.00' })],
  ['search', () => runToolContract(searchHtsTool, { query: 'batteries' })],
] as const)('explains how to recover when %s cannot get headers', async (_, call) => {
  vi.clearAllMocks();
  const result = await drive(call());
  const hint = 'USITC did not answer in time. Repeat the same call.';
  expect(result.structuredContent).toMatchObject({
    error: {
      code: JsonRpcErrorCode.Timeout,
      data: { retryable: true, reason: 'operation_deadline_exceeded', recovery: { hint } },
    },
  });
  expect(text(result)).toContain(hint);
  expect(fetch).toHaveBeenCalledTimes(9);
});
