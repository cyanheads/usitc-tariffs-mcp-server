/** @fileoverview Chapter browsing contracts at the MCP and USITC HTTP boundaries. */
import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { baseRows } from '../../../fixtures/tariffs/base-rows.js';
import { drive, json, text } from '../../../fixtures/tool-harness.js';

let requests: URL[];
let browse: typeof import('@/mcp-server/tools/definitions/browse-chapter.tool.js').browseChapterTool;
let edition: string;
let releaseChecks: string[];
let sectionHtml: string;
let chapterHtml: string;
let contentType: string;
const section85 =
  '<div class="misc_title">SECTION XVI</div><div class="misc_numbering">XVI-1</div><div class="misc_note_title">Note</div><ul class="no_liststyle"><li class="misc_listitem">Unnumbered section note.</li></ul>';
const chapter85 =
  '<div class="misc_title">CHAPTER 85</div><div class="misc_numbering">85-1</div><div class="misc_note_title">Statistical Notes</div><ul class="no_liststyle"><li value="2." class="misc_listitem">2. Battery energy storage system<ul class="no_liststyle"><li class="misc_listitem">(a) Café &amp; energy<ul class="no_liststyle"><li class="misc_listitem">(i) Owned text</li></ul></li><li class="misc_listitem">(b) Details<table class="misc_table"><tr><th>Code</th><th>Criterion</th></tr><tr><td>8507.60</td><td>Contained housing</td></tr></table></li></ul></li></ul>';

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-10T00:00:00Z'));
  vi.resetModules();
  requests = [];
  edition = '2026HTSRev23';
  releaseChecks = [];
  sectionHtml = section85;
  chapterHtml = chapter85;
  contentType = 'text/html; charset=ISO-8859-1';
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL) => {
      requests.push(url);
      switch (url.pathname) {
        case '/reststop/currentRelease':
          edition = releaseChecks.shift() ?? edition;
          return json({ name: edition });
        case '/reststop/releaseList':
          return json([
            { name: '2026HTSRev23' },
            { name: '2026HTSRev24' },
            { name: '2026HTSRev25' },
          ]);
        case '/reststop/exportList':
          return json(baseRows);
        case '/reststop/getSectionNotes':
        case '/reststop/getChapterNotes':
          return new Response(
            new Uint8Array(
              Buffer.from(
                (url.pathname.includes('Section') ? sectionHtml : chapterHtml).replaceAll(
                  '[edition]',
                  edition,
                ),
                'latin1',
              ),
            ),
            { headers: { 'content-type': contentType } },
          );
        default:
          throw new Error(`Unexpected USITC request to ${url.href}`);
      }
    }),
  );
  (await import('@/services/usitc/usitc-service.js')).initUsitcService();
  ({ browseChapterTool: browse } = await import(
    '@/mcp-server/tools/definitions/browse-chapter.tool.js'
  ));
});

function callNotes(chapter = '85', limit = 25, cursor?: string) {
  return drive(runToolContract(browse, { chapter, view: 'notes', limit, cursor }));
}

function assertParity(reply: Awaited<ReturnType<typeof runToolContract>>) {
  const result = browse.output.parse(reply.structuredContent);
  const body = text(reply).match(/```json\n([^\n]+)\n```/)?.[1];
  expect(body).toBeDefined();
  expect(JSON.parse(body ?? '')).toEqual(result);
  return result;
}

function assertReason(reply: Awaited<ReturnType<typeof runToolContract>>, reason: string) {
  expect(reply.isError).toBe(true);
  const contract = browse.errors?.find((error) => error.reason === reason);
  expect(contract).toBeDefined();
  expect(reply.structuredContent).toMatchObject({
    error: { code: contract?.code, data: { reason, recovery: { hint: contract?.recovery } } },
  });
  expect(text(reply)).toContain(reason);
  expect(text(reply)).toContain(contract?.recovery);
}

afterEach(async () => {
  (await import('@/services/usitc/usitc-service.js')).disposeUsitcService();
  vi.unstubAllGlobals();
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('chapter browsing', () => {
  it('warns only on pages with punctuation loss in section or chapter text', async () => {
    sectionHtml = section85.replace('Unnumbered', '?Quoted?');
    chapterHtml += '<div class="misc_paragraph">A garment?s sleeve</div>';
    const first = assertParity(await callNotes('85', 1));
    const second = assertParity(await callNotes('85', 1, first.page.nextCursor));
    const last = assertParity(await callNotes('85', 1, second.page.nextCursor));
    expect(first.notes?.[0]?.text).toContain('?Quoted?');
    expect(last.notes?.[0]?.text).toContain('garment?s');
    for (const page of [first, last, assertParity(await callNotes())])
      expect(page.notices.filter((line) => line.includes('punctuation'))).toHaveLength(1);
    expect(second.notices.join(' ')).not.toContain('punctuation');
  });

  it('defaults to the original headings response and reads only the tariff export', async () => {
    const response = await drive(runToolContract(browse, { chapter: '85', limit: 1 }));
    expect(response.isError).toBeUndefined();
    expect(response.structuredContent).toMatchObject({
      chapter: '85',
      headings: [{ code: '8507', rateLineCount: 2, statisticalLineCount: 3 }],
      page: { effectiveLimit: 1, returned: 1, total: 1 },
    });
    expect(response.structuredContent).not.toHaveProperty('view');
    expect(response.structuredContent).not.toHaveProperty('notes');
    expect(text(response)).toContain('"headings"');
    expect(requests.map((url) => url.pathname)).toEqual([
      '/reststop/currentRelease',
      '/reststop/releaseList',
      '/reststop/exportList',
      '/reststop/currentRelease',
    ]);
    const explicit = await drive(
      runToolContract(browse, { chapter: '85', view: 'headings', limit: 1 }),
    );
    expect(explicit.structuredContent).toEqual(response.structuredContent);
    expect(requests).toHaveLength(4);
  });

  it('retrieves section and chapter passages from the same chapter number', async () => {
    const response = await callNotes();
    expect(assertParity(response)).toMatchObject({
      view: 'notes',
      chapter: '85',
      documents: [
        {
          document: 'section',
          title: 'SECTION XVI',
          sourceUrl: 'https://hts.usitc.gov/reststop/getSectionNotes?doc=85',
        },
        {
          document: 'chapter',
          title: 'CHAPTER 85',
          sourceUrl: 'https://hts.usitc.gov/reststop/getChapterNotes?doc=85',
        },
      ],
      notes: [
        { document: 'section', group: 'Note', text: 'Unnumbered section note.' },
        {
          document: 'chapter',
          group: 'Statistical Notes',
          noteNumber: '2',
          text: '2. Battery energy storage system\n(a) Café & energy\n(i) Owned text\n(b) Details\nCode\tCriterion\n8507.60\tContained housing',
        },
      ],
      page: { returned: 2, total: 2 },
    });
    expect(
      requests
        .filter((url) => url.searchParams.has('doc'))
        .map((url) => [url.pathname, url.searchParams.get('doc')]),
    ).toEqual([
      ['/reststop/getSectionNotes', '85'],
      ['/reststop/getChapterNotes', '85'],
    ]);
    expect(response.structuredContent).not.toHaveProperty('headings');
  });

  it('paginates across the chapter 69 spacer without filling the gap in the published notes', async () => {
    sectionHtml =
      '<div class="misc_title">SECTION XIII</div><div class="misc_numbering">XIII-1</div>';
    chapterHtml =
      '<div class="misc_title">CHAPTER 69</div><div class="misc_note_title">Additional U.S. Notes</div><ul><li>3. Thickness.</li></ul><div class="misc_paragraph"></div><div class="misc_paragraph"> \t </div><ul><li>5. Other articles.</li></ul>';
    const first = assertParity(await callNotes('69', 1));
    expect(first.page).toMatchObject({ total: 2, returned: 1 });
    expect(first.notes).toEqual([
      {
        document: 'chapter',
        group: 'Additional U.S. Notes',
        noteNumber: '3',
        text: '3. Thickness.',
      },
    ]);
    const last = assertParity(await callNotes('69', 1, first.page.nextCursor));
    expect(last.notes).toEqual([
      {
        document: 'chapter',
        group: 'Additional U.S. Notes',
        noteNumber: '5',
        text: '5. Other articles.',
      },
    ]);
    expect(last.page).toEqual({ total: 2, returned: 1, effectiveLimit: 1 });
  });

  it('reads dotted paragraphs and bare note numbers without changing the published text', async () => {
    chapterHtml =
      '<div class="misc_title">CHAPTER 85</div><div class="misc_note_title">Notes</div><ul><li>2\t For a list of approved standards</li><li>10 Heading 8537</li><li>   1    For the purposes of statistical reporting</li></ul><div class="misc_paragraph"><u>Subheading Note</u></div><div class="misc_paragraph">1. Subheading 6005.35</div><div class="misc_paragraph">2 Another paragraph</div>';
    const { notes } = assertParity(await callNotes());
    expect(notes?.map(({ noteNumber, text }) => [noteNumber, text])).toEqual([
      [undefined, 'Unnumbered section note.'],
      ['2', '2 For a list of approved standards'],
      ['10', '10 Heading 8537'],
      ['1', '1 For the purposes of statistical reporting'],
      ['1', '1. Subheading 6005.35'],
      ['2', '2 Another paragraph'],
    ]);
  });

  it('keeps tariff references, ordinary text and numeric tables unnumbered', async () => {
    chapterHtml =
      '<div class="misc_title">CHAPTER 85</div><div class="misc_note_title">Notes</div><ul><li>8507.60.00 Lithium-ion</li><li>8507 Heading</li><li>85076000 Rate line</li></ul><div class="misc_paragraph">See note 2.</div><table class="misc_table"><tr><td>3.</td><td>Cells</td></tr></table>';
    const { notes } = assertParity(await callNotes());
    expect(notes?.map(({ text }) => text)).toEqual([
      'Unnumbered section note.',
      '8507.60.00 Lithium-ion',
      '8507 Heading',
      '85076000 Rate line',
      'See note 2.',
      '3.\tCells',
    ]);
    for (const note of notes ?? []) expect(note).not.toHaveProperty('noteNumber');
  });

  it('continues only the original note snapshot and rejects mismatched selectors and offsets', async () => {
    const first = assertParity(await callNotes('85', 1));
    const cursor = first.page.nextCursor;
    if (!cursor) throw new Error('Expected continuation');
    expect(first.notes).toEqual([
      { document: 'section', group: 'Note', text: 'Unnumbered section note.' },
    ]);
    const initialRequests = requests.length;
    const continuation = assertParity(await callNotes('85', 1, cursor));
    expect(continuation.notes).toEqual([
      expect.objectContaining({ document: 'chapter', noteNumber: '2' }),
    ]);
    expect(continuation.page).toEqual({ total: 2, returned: 1, effectiveLimit: 1 });
    assertReason(await callNotes('84', 1, cursor), 'invalid_cursor');
    assertReason(await callNotes('85', 2, cursor), 'invalid_cursor');
    assertReason(
      await drive(runToolContract(browse, { chapter: '85', view: 'headings', limit: 1, cursor })),
      'invalid_cursor',
    );
    const pastEnd = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(cursor, 'base64url').toString()), offset: 2 }),
    ).toString('base64url');
    assertReason(await callNotes('85', 1, pastEnd), 'invalid_cursor');
    expect(requests).toHaveLength(initialRequests);
  });

  it('clamps the whole-passage limit without dropping the remaining passages', async () => {
    chapterHtml = `<div class="misc_title">CHAPTER 85</div><div class="misc_note_title">Notes</div><ul>${Array.from({ length: 103 }, (_, index) => `<li>${index + 1}. Complete note.</li>`).join('')}</ul>`;
    const response = await callNotes('85', 101);
    const first = assertParity(response);
    expect(first.page).toMatchObject({ total: 104, returned: 100, effectiveLimit: 100 });
    expect(response.structuredContent).toMatchObject({
      notice: expect.stringContaining('clamped to the 100-item page cap'),
    });
    expect(text(response)).toContain('clamped to the 100-item page cap');
    const next = assertParity(await callNotes('85', 101, first.page.nextCursor));
    expect(next.notes?.map(({ noteNumber }) => noteNumber)).toEqual(['100', '101', '102', '103']);
    expect(next.page).toEqual({ total: 104, returned: 4, effectiveLimit: 100 });
  });

  it('continues a single published provenance after overlapping cold reads of identical notes', async () => {
    const [first, second] = await drive(
      Promise.all([
        runToolContract(browse, { chapter: '85', view: 'notes', limit: 1 }),
        runToolContract(browse, { chapter: '85', view: 'notes', limit: 1 }),
      ]),
    );
    const original = assertParity(first);
    expect(assertParity(second).documents).toEqual(original.documents);
    const continued = assertParity(await callNotes('85', 1, original.page.nextCursor));
    expect(continued.documents).toEqual(original.documents);
    expect(continued.source).toEqual(original.source);
  });

  it('preserves a verified title-only section and subchapter scopes within Chapter 98', async () => {
    sectionHtml =
      '<div class="misc_title">SECTION XXII</div><div class="misc_numbering">XXII-1</div>';
    chapterHtml =
      '<hr><div class="misc_title">CHAPTER 98</div><div class="misc_note_title">Statistical Notes</div><ul><table class="misc_table"><tr><td>NOTICE TO EXPORTERS</td></tr><tr><td>Reporting note.</td></tr></table></ul><hr><div class="misc_title">SUBCHAPTER I</div><div class="misc_note_title">U.S. Notes</div><ul><li>1. First subchapter.</li></ul><hr><div class="misc_title">SUBCHAPTER XXIII</div><div class="misc_paragraph">Introductory text.</div><div class="misc_paragraph">U.S. Notes</div><ul><li>1. Second subchapter.</li></ul>';
    const result = assertParity(await callNotes('98'));
    expect(result.documents?.map(({ title }) => title)).toEqual(['SECTION XXII', 'CHAPTER 98']);
    expect(result.notes).toEqual([
      {
        document: 'chapter',
        group: 'Statistical Notes',
        text: 'NOTICE TO EXPORTERS\nReporting note.',
      },
      {
        document: 'chapter',
        subchapter: 'I',
        group: 'U.S. Notes',
        noteNumber: '1',
        text: '1. First subchapter.',
      },
      { document: 'chapter', subchapter: 'XXIII', text: 'Introductory text.' },
      {
        document: 'chapter',
        subchapter: 'XXIII',
        group: 'U.S. Notes',
        noteNumber: '1',
        text: '1. Second subchapter.',
      },
    ]);
  });

  it('returns a reserved chapter as an explicit empty collection without requesting notes', async () => {
    const response = await callNotes('77');
    expect(assertParity(response)).toMatchObject({
      documents: [],
      notes: [],
      page: { total: 0, returned: 0, effectiveLimit: 25 },
    });
    expect(response.structuredContent).toMatchObject({
      notice: expect.stringContaining('reserved'),
    });
    expect(text(response)).toContain('reserved');
    expect(requests.every((url) => !url.searchParams.has('doc'))).toBe(true);
  });

  it.each([
    [
      'mismatched section',
      section85.replace('SECTION XVI', 'SECTION IV'),
      'text/html; charset=utf-8',
    ],
    ['blank section', ' ', 'text/html; charset=utf-8'],
    [
      'unrecognized section markup',
      '<div class="misc_title">SECTION XVI</div><article>Notes</article>',
      'text/html; charset=utf-8',
    ],
    [
      'empty section group',
      '<div class="misc_title">SECTION XVI</div><div class="misc_numbering">XVI-1</div><div class="misc_note_title">Notes</div>',
      'text/html; charset=utf-8',
    ],
    [
      'empty list item after a valid passage',
      '<div class="misc_title">SECTION XVI</div><div class="misc_note_title">Notes</div><ul><li>1. First.</li><li> </li></ul>',
      'text/html; charset=utf-8',
    ],
    [
      'group containing only paragraph spacers',
      '<div class="misc_title">SECTION XVI</div><div class="misc_note_title">Notes</div><div class="misc_paragraph"></div><div class="misc_note_title">U.S. Notes</div><ul><li>1. Second group.</li></ul>',
      'text/html; charset=utf-8',
    ],
    ['undeclared charset', section85, 'text/html'],
  ])('reports the notes structure error on both surfaces for %s', async (_case, html, header) => {
    sectionHtml = html;
    contentType = header;
    assertReason(await callNotes(), 'notes_structure_changed');
  });

  it('checks both notes bodies again after an edition transition', async () => {
    sectionHtml = section85.replace('Unnumbered section note.', '[edition] section note.');
    chapterHtml = chapter85.replace('Battery energy storage system', '[edition] chapter note');
    releaseChecks = ['2026HTSRev23', '2026HTSRev24', '2026HTSRev24'];
    const result = assertParity(await callNotes());
    expect(result.release.name).toBe('2026HTSRev24');
    expect(result.notes?.map(({ text }) => text.split('\n')[0])).toEqual([
      '2026HTSRev24 section note.',
      '2. 2026HTSRev24 chapter note',
    ]);
    expect(requests.filter((url) => url.searchParams.has('doc'))).toHaveLength(4);
  });

  it('refuses to continue the saved passages after the checked edition changes', async () => {
    const result = assertParity(await callNotes('85', 1));
    edition = '2026HTSRev24';
    await vi.advanceTimersByTimeAsync(61_000);
    assertReason(await callNotes('85', 1, result.page.nextCursor), 'cursor_expired');
    expect(requests.filter((url) => url.searchParams.has('doc'))).toHaveLength(2);
  });

  it('reports edition churn, reserved input boundaries, and the Chapter 99 route', async () => {
    assertReason(await callNotes('99'), 'chapter99_notes_route');
    assertReason(await callNotes('00'), 'invalid_code');
    expect(requests).toEqual([]);
    releaseChecks = ['2026HTSRev23', '2026HTSRev24', '2026HTSRev25'];
    assertReason(await callNotes(), 'release_changed');
  });
});
