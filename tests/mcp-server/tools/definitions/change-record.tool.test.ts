/**
 * @fileoverview Published editions and their Change Record PDFs through the tariff tool.
 * @module tests/mcp-server/tools/definitions/change-record.tool.test
 */
import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { textPdf } from '../../../fixtures/pdf.js';
import { drive, json, text } from '../../../fixtures/tool-harness.js';

const current = '2026HTSRev24';
const annual = '2025HTSBasic';
let requests: URL[];
let body: Uint8Array<ArrayBuffer>;
let historical: string | undefined;
let tool: typeof import('@/mcp-server/tools/definitions/list-reference.tool.js').listReferenceTool;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  requests = [];
  historical = undefined;
  body = new Uint8Array();
  vi.stubGlobal('fetch', async (input: URL) => {
    const url = new URL(input);
    requests.push(url);
    if (url.pathname.endsWith('/currentRelease')) return json({ name: current });
    if (url.pathname.endsWith('/releaseList'))
      return json([
        { name: current, creator: 'internal' },
        { name: annual, description: 'Basic' },
        ...(historical ? [{ name: historical }] : []),
      ]);
    if (url.pathname.endsWith('/file')) return new Response(body);
    throw new Error('Unexpected URL');
  });
  (await import('@/services/usitc/usitc-service.js')).initUsitcService();
  tool = (await import('@/mcp-server/tools/definitions/list-reference.tool.js')).listReferenceTool;
});

afterEach(async () => {
  (await import('@/services/usitc/usitc-service.js')).disposeUsitcService();
  vi.unstubAllGlobals();
  vi.clearAllTimers();
  vi.useRealTimers();
});

it('keeps padded release requests on the metadata path and projects only public fields', async () => {
  const reply = await drive(
    runToolContract<Parameters<typeof runToolContract>[0]>(tool, { topic: ' ReLeAsEs ' }),
  );
  expect(reply.structuredContent).toMatchObject({
    topic: 'releases',
    items: [{ name: current }, { name: annual, description: 'Basic' }],
  });
  expect(reply.structuredContent).not.toHaveProperty('items.0.creator');
  expect(text(reply)).not.toContain('internal');
  expect(requests.some((request) => request.pathname.endsWith('/file'))).toBe(false);
});

it('accepts a Change Record query on the reference tool', () => {
  expect(tool.input.safeParse({ topic: 'changes', edition: annual }).success).toBe(true);
});

it.each([
  ['2020HTSARevision9', '2020 Revision 9'],
  ['2020HTSARev14c', '2020 Revision 14'],
  ['2021HTSABasicRev12', '2021 Basic Revision 12'],
  ['2021HTSAPrelimRev3', '2021 Preliminary Revision 3'],
  ['2022HTSABasicRev1B', '2022 Basic and Revision 1'],
  ['2018HTSARevision4_1', '2018 Revision 4.1 Edition'],
  ['2018BasicEdition', '2018 Basic Edition'],
  ['chapter98', '2016 Basic Edition'],
])('verifies archive name %s against the printed edition', async (edition, label) => {
  historical = edition;
  body = textPdf([
    [
      ...line(750, `Change Record (${label})`),
      ...line(730, 'Changes since the previous release.'),
      ...line(700, ...header),
      ...line(680, ...row),
    ],
  ]);
  expect(success(await call({ edition })).release.name).toBe(edition);
});

it('refuses a mismatched revision of the same year', async () => {
  historical = '2021HTSAPrelimRev3';
  body = textPdf([
    [
      ...line(750, 'Change Record (2021 Basic Revision 3)'),
      ...line(730, 'Changes since the previous release.'),
      ...line(700, ...header),
      ...line(680, ...row),
    ],
    glossary,
  ]);
  error(
    await call({ edition: historical }),
    'pdf_unreadable',
    'Open the source URL to inspect the published Change Record.',
  );
});

function line(y: number, ...cells: string[]) {
  return cells.flatMap((value, index) =>
    value
      ? [
          `1 0 0 1 ${[30, 220, 380, 490, 550][index]} ${y} Tm (${value.replace(/[\\()]/gu, '\\$&')}) Tj`,
        ]
      : [],
  );
}
const header = ['Item changed', 'Nature of change', 'Effective date', 'Source'];
const annualHeader = [...header, 'Edition'];
const annualTitle = [
  ...line(750, 'CHANGE RECORD (2025)'),
  ...line(735, 'Changes since the last printed edition. Excludes staged rates.'),
];
const revisionTitle = [
  ...line(750, 'Harmonized Tariff Schedule of the United States (2026 Revision 24)'),
  ...line(735, 'Change Record'),
  ...line(720, 'Updates following 2026 Revision 23. Excludes endnotes.'),
];
const row = ['9903.45.40', 'Established', 'December 4, 2026', 'Notice'];
const glossary = [
  ...line(700, 'Term', 'Meaning'),
  ...line(680, 'Established', 'Insertion of a new HTS number or note'),
];
/** Advance pacing only. The PDF worker loads on real microtasks after the file request. */
async function call(
  input: {
    topic?: 'changes' | 'releases';
    edition?: string | undefined;
    limit?: number;
    cursor?: string | undefined;
  } = {},
) {
  const start = requests.length;
  const result = runToolContract(tool, { topic: 'changes', ...input });
  for (let step = 0; step < 5; step++) {
    await vi.advanceTimersByTimeAsync(1000);
    if (requests.slice(start).some((url) => url.pathname.endsWith('/file'))) break;
  }
  return result;
}

function success(reply: Awaited<ReturnType<typeof call>>) {
  expect(reply.isError, text(reply)).not.toBe(true);
  const result = tool.output.parse(reply.structuredContent);
  const rendered = text(reply);
  expect(rendered).toContain(JSON.stringify(result));
  expect(rendered).toContain(result.source.scheduleUrl);
  expect(rendered).toContain(`totalCount: ${result.page.total}`);
  expect(reply.structuredContent).toMatchObject({ totalCount: result.page.total });
  return result;
}

function error(reply: Awaited<ReturnType<typeof call>>, reason: string, hint: string) {
  expect(reply.isError).toBe(true);
  expect(reply.structuredContent).toMatchObject({
    error: { data: { reason, recovery: { hint } } },
  });
  expect(text(reply)).toContain(reason);
  expect(text(reply)).toContain(hint);
}

it('reads the current revision, excluding the glossary and preserving repeated items', async () => {
  body = textPdf([
    [...revisionTitle, ...line(700, ...header), ...line(685, ...row), ...line(670, ...row)],
    glossary,
  ]);
  const result = success(await call({ edition: '  ' }));
  expect(result.release.name).toBe(current);
  expect(result.source.scheduleUrl).toBe(
    'https://hts.usitc.gov/reststop/file?release=2026HTSRev24&filename=Change+Record',
  );
  expect(result.source.retrievedAt).toEqual(expect.any(String));
  expect(result.notices).toContain('Updates following 2026 Revision 23. Excludes endnotes.');
  const expected = {
    kind: 'change',
    item: '9903.45.40',
    nature: 'Established',
    effectiveDate: 'December 4, 2026',
    source: 'Notice',
  };
  expect(result.items).toEqual([expected, expected]);
  expect(result).not.toHaveProperty('decoder');
  expect(result.page).toEqual({ total: 2, returned: 2, effectiveLimit: 25 });
});

it('joins wrapped cells across repeated headers and keeps the requested Basic edition', async () => {
  body = textPdf([
    [
      ...annualTitle,
      ...line(700, ...annualHeader),
      ...line(
        680,
        'General note 29, chapter rule 1 for',
        'Technical Correction',
        'July 1, 2021',
        'PP 10875',
        '2025',
      ),
      ...line(665, 'chapter 64'),
      ...line(
        650,
        '0201.10.50',
        'Technical correction (P+ was',
        'January 1, 2020',
        'PP 7987',
        '2025',
      ),
    ],
    [
      ...line(700, ...annualHeader),
      ...line(685, '', 'removed)'),
      ...line(665, '0403.20.05', 'Technical Correction', 'N/A', 'N/A', 'Rev 2'),
    ],
  ]);
  const result = success(await call({ edition: ' 2025HTSBasic ' }));
  expect(result.release).toMatchObject({ name: annual, description: 'Basic' });
  expect(result.source.scheduleUrl).toContain('release=2025HTSBasic');
  expect(result.notices).toContain(
    'Changes since the last printed edition. Excludes staged rates.',
  );
  expect(result.items).toMatchObject([
    { item: 'General note 29, chapter rule 1 for chapter 64', revision: '2025' },
    { item: '0201.10.50', nature: 'Technical correction (P+ was removed)' },
    { item: '0403.20.05', effectiveDate: 'N/A', source: 'N/A', revision: 'Rev 2' },
  ]);
});

it('clamps whole rows, binds every selector, detects a replaced document and rejects past-end offsets', async () => {
  const pages = Array.from({ length: 6 }, (_, i) => [
    ...(i ? [] : annualTitle),
    ...line(700, ...annualHeader),
    ...Array.from({ length: 40 }, (_, j) =>
      line(680 - j * 15, String(i * 40 + j), 'Modified', 'N/A', 'N/A', 'Rev 2'),
    ).flat(),
  ]);
  body = textPdf(pages);
  const input = { edition: annual, limit: 101 };
  const first = await call(input);
  expect(text(first)).toContain('Requested limit 101 was clamped');
  expect(first.structuredContent).toMatchObject({
    notice: expect.stringContaining('Requested limit 101 was clamped'),
  });
  const a = success(first);
  expect(a.page).toMatchObject({ total: 240, returned: 100, effectiveLimit: 100 });
  const cursor = a.page.nextCursor;
  if (!cursor) throw new Error('Missing changes cursor.');
  const requestCount = requests.length;
  const invalid = 'Repeat usitc_list_reference without cursor for the desired topic.';
  for (const other of [
    { edition: current },
    { limit: 100 },
    { topic: 'releases', edition: undefined },
  ] as const)
    error(await call({ ...input, cursor, ...other }), 'invalid_cursor', invalid);
  expect(requests).toHaveLength(requestCount);
  const b = success(await call({ ...input, cursor }));
  const c = success(await call({ ...input, cursor: b.page.nextCursor }));
  expect(c.page).toEqual({ total: 240, returned: 40, effectiveLimit: 100 });
  expect(
    [...a.items, ...b.items, ...c.items].map((item) => item.kind === 'change' && item.item),
  ).toEqual(Array.from({ length: 240 }, (_, i) => String(i)));
  const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
  for (const offset of [240, 241]) {
    const token = Buffer.from(JSON.stringify({ ...decoded, offset })).toString('base64url');
    error(await call({ ...input, cursor: token }), 'invalid_cursor', invalid);
  }
  body = textPdf(pages.slice(0, 4));
  error(
    await call({ ...input, cursor }),
    'cursor_expired',
    'Repeat usitc_list_reference without cursor to obtain current reference entries.',
  );
});

it('rejects unknown or misplaced editions before file retrieval', async () => {
  const hint =
    'Omit edition or use topic changes with a name from usitc_list_reference topic releases.';
  error(await call({ topic: 'releases', edition: annual }), 'invalid_edition', hint);
  expect(requests).toHaveLength(0);
  error(await call({ edition: 'unknown' }), 'invalid_edition', hint);
  expect(requests.map((url) => url.pathname)).toEqual(['/reststop/releaseList']);
});

it('uses PDF cell boundaries for simultaneous wraps and split fragments', async () => {
  const columns = [20, 210, 370, 480, 540, 600];
  const clips = (bottom: number, height: number) =>
    columns.slice(1).map((end, i) => {
      const start = columns[i];
      if (start === undefined) throw new Error('Missing column.');
      return `ET q ${start} ${bottom} ${end - start} ${height} re W n Q BT /F1 11 Tf`;
    });
  body = textPdf([
    [
      ...annualTitle,
      ...clips(695, 15),
      ...line(700, ...annualHeader),
      ...clips(650, 44),
      ...line(680, 'General note 29,', 'Technical correction', 'January 1,', 'PP', 'Rev'),
      ...line(665, 'chapter 64', '(P+ removed)', '2025', '10875', '2'),
      ...clips(630, 19),
      ...line(635, ...row, '2025'),
    ],
  ]);
  const result = success(await call({ edition: annual }));
  expect(result.items).toMatchObject([
    {
      item: 'General note 29, chapter 64',
      nature: 'Technical correction (P+ removed)',
      effectiveDate: 'January 1, 2025',
      source: 'PP 10875',
      revision: 'Rev 2',
    },
    { item: '9903.45.40' },
  ]);
});

it.each([
  {
    name: 'wrong edition',
    pages: [[...revisionTitle, ...line(700, ...header), ...line(685, ...row)], glossary],
  },
  {
    name: 'wrong document',
    pages: [
      [
        ...line(750, 'General Notes (2025)'),
        ...line(700, ...annualHeader),
        ...line(685, ...row, '2025'),
      ],
    ],
  },
  { name: 'empty table', pages: [[...annualTitle, ...line(700, ...annualHeader)]] },
  {
    name: 'truncated tariff row after complete rows',
    pages: [
      [
        ...annualTitle,
        ...line(700, ...annualHeader),
        ...line(685, ...row, '2025'),
        ...line(670, '9903.45.53'),
      ],
    ],
  },
  {
    name: 'data rows after the glossary',
    pages: [
      [...annualTitle, ...line(700, ...annualHeader), ...line(685, ...row, '2025')],
      [...glossary, ...line(660, ...row, '2025')],
    ],
  },
  {
    name: 'conflicting edition titles',
    pages: [
      [
        ...line(770, 'Harmonized Tariff Schedule of the United States (2025)'),
        ...line(750, 'Change Record (2024)'),
        ...line(735, 'Changes since last edition.'),
        ...line(700, ...annualHeader),
        ...line(685, ...row, '2025'),
      ],
    ],
  },
  {
    name: 'missing source',
    pages: [
      [
        ...annualTitle,
        ...line(700, ...annualHeader),
        ...line(685, ...row, '2025'),
        ...line(670, '9903.45.53', 'Modified', 'N/A', '', '2025'),
      ],
    ],
  },
  {
    name: 'lost continuation header',
    pages: [
      [...annualTitle, ...line(700, ...annualHeader), ...line(685, ...row, '2025')],
      line(700, ...row, '2025'),
    ],
  },
  {
    name: 'missing revision',
    pages: [[...annualTitle, ...line(700, ...annualHeader), ...line(685, ...row)]],
  },
])('fails explicitly on $name instead of returning a partial page', async ({ pages }) => {
  body = textPdf(pages);
  const reply = await call({ edition: annual });
  error(reply, 'pdf_unreadable', 'Open the source URL to inspect the published Change Record.');
  const sourceUrl =
    'https://hts.usitc.gov/reststop/file?release=2025HTSBasic&filename=Change+Record';
  expect(reply.structuredContent).toMatchObject({
    error: { data: { sourceUrl, retryable: false } },
  });
  expect(text(reply)).toContain(sourceUrl);
});
