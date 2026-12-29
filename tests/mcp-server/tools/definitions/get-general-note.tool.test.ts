/**
 * @fileoverview General Note retrieval through the real PDF reader, tool contract and fake HTTP.
 * @module tests/mcp-server/tools/definitions/get-general-note.tool
 */
import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { getGeneralNoteTool as tool } from '@/mcp-server/tools/definitions/get-general-note.tool.js';
import { lookupDutyRateTool } from '@/mcp-server/tools/definitions/lookup-duty-rate.tool.js';
import { disposeUsitcService, initUsitcService } from '@/services/usitc/usitc-service.js';
import { linesPdf } from '../../../fixtures/pdf.js';
import { drive as driveTimers, json, text } from '../../../fixtures/tool-harness.js';

const header = 'Harmonized Tariff Schedule of the United States Revision 24 (2026)';
const first = '11. United States-Mexico-Canada Agreement.\n8507.10 through\n8507.50';
let pages: string[];
let requests: URL[];
let hung: boolean;

beforeAll(() => {
  vi.useFakeTimers();
});
beforeEach(() => {
  pages = [first, 'Other text', 'Rule for heading 8507.', 'Subheading 8507.30'];
  requests = [];
  hung = false;
  vi.stubGlobal('fetch', async (url: URL, init: RequestInit) => {
    requests.push(url);
    if (hung)
      return new Promise((_resolve, reject) =>
        init.signal?.addEventListener('abort', () => reject(init.signal?.reason)),
      );
    const release = { name: '2026HTSRev24' };
    if (url.pathname.endsWith('file'))
      return new Response(linesPdf(pages.map((page) => `${page}\n${header}`)));
    if (url.pathname.endsWith('releaseList')) return json([release]);
    if (url.pathname.endsWith('exportList'))
      return json([
        { indent: '0', htsno: '8507.30.00', description: 'Cells', special: 'Free (S+,KR,NP,ZZ)' },
      ]);
    return json(release);
  });
  initUsitcService();
});
afterEach(() => {
  vi.unstubAllGlobals();
});
afterAll(() => {
  disposeUsitcService();
  vi.clearAllTimers();
  vi.useRealTimers();
});

/** Only advance source pacing. Module loading and PDF processing run independently of fake time. */
async function drive(promise: Promise<Reply>) {
  if (hung) return driveTimers(promise);
  const start = requests.length;
  let settled = false;
  const result = promise.finally(() => {
    settled = true;
  });
  for (let step = 0; step < 10 && !settled; step++) {
    if (requests.slice(start).some((url) => url.pathname.endsWith('/file'))) break;
    await vi.advanceTimersByTimeAsync(1000);
  }
  return result;
}

type Reply = Awaited<ReturnType<typeof runToolContract>>;

function checkError(reply: Reply, reason: string, hint: string) {
  expect(reply.isError).toBe(true);
  expect(reply.structuredContent).toMatchObject({
    error: { data: { reason, recovery: { hint } } },
  });
  expect(text(reply)).toContain(reason);
  expect(text(reply)).toContain(hint);
}

function checked(reply: Reply) {
  expect(reply.isError, text(reply)).not.toBe(true);
  const result = tool.output.parse(reply.structuredContent);
  expect(text(reply)).toContain(JSON.stringify(result));
  expect(text(reply)).toContain(`totalCount: ${result.page.total}`);
  return result;
}

it('filters before pagination, retaining page numbers and binding normalized selectors and PDF bytes', async () => {
  const args = { note: 11, find: '8507.30', limit: 1 };
  const result = checked(await drive(runToolContract(tool, args)));
  expect(result.release.name).toBe('2026HTSRev24');
  expect(result.documentPages).toBe(4);
  expect(result.items).toEqual([{ page: 1, text: `${first}\n${header}` }]);
  expect(result.page.total).toBe(3);
  const cursor = result.page.nextCursor;
  const second = checked(
    await drive(runToolContract(tool, { ...args, note: '11', find: ' 8507-30 ', cursor })),
  );
  expect(second.items[0]?.page).toBe(3);
  const last = checked(
    await drive(runToolContract(tool, { ...args, cursor: second.page.nextCursor })),
  );
  expect(last.items[0]?.page).toBe(4);
  expect(last.page.nextCursor).toBeUndefined();
  const past = Buffer.from(
    JSON.stringify({ ...JSON.parse(Buffer.from(cursor!, 'base64url').toString()), offset: 3 }),
  ).toString('base64url');
  for (const override of [{ find: '8507.60' }, { limit: 2 }, { note: 4 }, { cursor: past }]) {
    checkError(
      await drive(runToolContract(tool, { ...args, cursor, ...override })),
      'invalid_cursor',
      'Repeat usitc_get_general_note without cursor for the desired note and filter.',
    );
  }
  pages[1] = 'Changed nonmatching text';
  checkError(
    await drive(runToolContract(tool, { ...args, cursor })),
    'cursor_expired',
    'Repeat usitc_get_general_note without cursor for the current PDF.',
  );
});

it('reports a genuine miss and clamping on both surfaces', async () => {
  const reply = await drive(runToolContract(tool, { note: '11', find: '8506.20', limit: 101 }));
  expect(checked(reply)).toMatchObject({
    documentPages: 4,
    items: [],
    page: { total: 0, effectiveLimit: 100 },
  });
  expect(reply.structuredContent).toMatchObject({
    notice: expect.stringContaining('does not rule out coverage'),
  });
  expect(text(reply)).toContain('clamped');
  expect(text(reply)).toContain('does not rule out coverage');
});

it('returns complete pages up to the cap', async () => {
  pages = [first, ...Array.from({ length: 100 }, (_, i) => `Rule ${i}`)];
  const result = checked(await drive(runToolContract(tool, { note: 11, find: ' ', limit: 200 })));
  expect(result.page).toMatchObject({ total: 101, returned: 100, nextCursor: expect.any(String) });
  expect(result.items[99]?.page).toBe(100);
});

it.each([
  [
    'interpretation',
    'General Rules of Interpretation',
    'GENERAL RULES OF INTERPRETATION\n1. Classification',
  ],
  [
    'statistical',
    'General Statistical Notes',
    'GENERAL STATISTICAL NOTES\n1. Statistical Requirements',
  ],
  [
    '04',
    'General Note 4',
    '4. Products of Countries Designated Beneficiary Developing Countries\nKenya\nSaint Vincent and the\nGrenadines',
  ],
  [9, 'General Note 9', '9. United States-Canada Free-Trade Agreement. (Suspended)'],
  [
    12,
    'General Note 12',
    '12. North American Free Trade Agreement. [Note deleted]\n13. Pharmaceutical products.',
  ],
] as const)('reads %s from the correct file', async (note, filename, body) => {
  pages = [body];
  const result = checked(
    await drive(
      runToolContract(tool, {
        note,
        ...(note === '04' && { find: 'Saint Vincent and the Grenadines' }),
      }),
    ),
  );
  expect(result.items[0]?.text).toContain(body);
  expect(new URL(result.source.scheduleUrl).searchParams.get('filename')).toBe(filename);
});

it.each([0, 19, 24, 37, 1.5, '', '2.5', '-11', '11x'])(
  'rejects invalid note %s before fetch',
  async (note) => {
    expect((await runToolContract(tool, { note })).isError).toBe(true);
    expect(requests).toHaveLength(0);
  },
);

it.each([
  ['33. United States-Korea Free Trade Agreement.'],
  [first, ''],
  [first, 'Annotated for Statistical Reporting Purposes\nGN p.2\nUSMCA'],
  [first, 'Unrelated\nHarmonized Tariff Schedule of the United States Revision 25 (2026)'],
])('rejects partial or mismatched PDF %s', async (...content) => {
  pages = content;
  const reply = await drive(runToolContract(tool, { note: 11 }));
  checkError(reply, 'pdf_unreadable', 'Open the source URL to inspect the published PDF.');
  expect(text(reply)).toContain('https://hts.usitc.gov/reststop/file');
});

it('surfaces the shared source deadline', async () => {
  hung = true;
  checkError(
    await drive(runToolContract(tool, { note: 11 })),
    'operation_deadline_exceeded',
    'USITC did not answer in time. Repeat the same call.',
  );
});

it('follows the exact decoded program from a mixed rate cell without doing extra lookups', async () => {
  const reply = await drive(
    runToolContract(lookupDutyRateTool, { code: '85073000', countryCode: 'KE' }),
  );
  const result = lookupDutyRateTool.output.parse(reply.structuredContent);
  expect(requests.some((url) => url.pathname.endsWith('file'))).toBe(false);
  expect(result.countryAssessment.membershipCoverage).toBe('unknown');
  const programs = result.specialPrograms!.clauses[0]!.programs;
  expect(programs.map((p) => p.noteFollowUp?.arguments.note)).toEqual([
    11,
    33,
    undefined,
    undefined,
  ]);
  expect(text(reply)).toContain(JSON.stringify(result));
  expect(
    checked(await drive(runToolContract(tool, programs[0]!.noteFollowUp!.arguments))).note,
  ).toBe(11);
});
