/**
 * @fileoverview Verify independent Subchapter II and III schedule checks under one paced run.
 * @module tests/scripts/verify-chapter99.test
 */
import { describe, expect, it, vi } from 'vitest';
import {
  chapter99Reviews,
  chapter99SubchapterIIIReview,
  chapter99SubchapterIIReview,
} from '../../scripts/verify-chapter99.js';
import {
  main,
  VerificationError,
  type VerifyDependencies,
  verifyReviews,
} from '../../scripts/verify-pdfs.js';

function schedule(part: string, revision: number, pageCount?: number, lastHeading?: string) {
  const pages = pageCount ?? (part === 'II' ? 167 : 539);
  const last = lastHeading ?? (part === 'II' ? '9902.18.03' : '9903.96.03');
  return Array.from({ length: pages }, (_, i) => {
    const text =
      i === 0
        ? `SUBCHAPTER ${part}`
        : i === pages - 1
          ? `Heading/ Stat.\n${last}`
          : `Heading/ Stat.\nArticle ${i}`;
    return `Harmonized Tariff Schedule of the United States Revision ${revision} (2026)\n99 - ${part} - ${i + 1}\n${text}\n\f`;
  }).join('');
}

function harness() {
  const requests: string[] = [];
  const documents = new Map<string, string>();
  for (const revision of [23, 24, 25]) {
    for (const part of ['II', 'III']) {
      documents.set(`%PDF-${part}-${revision}`, schedule(part, revision));
    }
  }
  const current = vi.fn(() => Response.json({ name: '2026HTSRev25' }));
  const dependencies: VerifyDependencies = {
    async fetch(url, init) {
      requests.push(url);
      expect(init.redirect).toBe('manual');
      if (url.endsWith('/currentRelease')) return current();
      const params = new URL(url).searchParams;
      const part = params.get('filename')?.split('_')[1];
      const revision = params.get('release')?.slice(-2);
      return new Response(`%PDF-${part}-${revision}`);
    },
    async extract(bytes) {
      const body = documents.get(new TextDecoder().decode(bytes));
      if (body === undefined) throw new Error('Unexpected PDF.');
      return body;
    },
    async wait(ms) {
      requests.push(`wait ${ms}`);
    },
  };
  return { dependencies, documents, requests, current };
}

describe('Chapter 99 review', () => {
  it('paces every request under one pre/post currentRelease check and prints both independent entries on match', async () => {
    const { requests, dependencies } = harness();
    const reviews = chapter99Reviews.map((review) => ({ ...review, editions: [] }));
    const result = await verifyReviews(reviews, undefined, dependencies);
    expect(result.exitCode).toBe(0);
    expect(result.lines).toEqual([
      expect.stringContaining('Chapter 99_II in 2026HTSRev25 matches the reviewed 2026HTSRev24'),
      "Add to verifiedChapter99SubchapterIIEditions in src/services/chapter99/chapter99-context.ts: '2026HTSRev25'",
      expect.stringContaining('Chapter 99_III in 2026HTSRev25 matches the reviewed 2026HTSRev24'),
      "Add to verifiedChapter99SubchapterIIIEditions in src/services/chapter99/chapter99-context.ts: '2026HTSRev25'",
    ]);
    const source = 'https://hts.usitc.gov/reststop';
    expect(requests).toEqual([
      `${source}/currentRelease`,
      'wait 1000',
      `${source}/file?release=2026HTSRev24&filename=Chapter%2099_II`,
      'wait 1000',
      `${source}/file?release=2026HTSRev25&filename=Chapter%2099_II`,
      'wait 1000',
      `${source}/file?release=2026HTSRev24&filename=Chapter%2099_III`,
      'wait 1000',
      `${source}/file?release=2026HTSRev25&filename=Chapter%2099_III`,
      'wait 1000',
      `${source}/currentRelease`,
    ]);
  });

  it('reports already covered for both schedules on the reviewed edition without duplicate downloads', async () => {
    const { requests, dependencies } = harness();
    const result = await verifyReviews(chapter99Reviews, '2026HTSRev24', dependencies);
    expect(result.exitCode).toBe(0);
    expect(result.lines).toEqual([
      expect.stringContaining('Chapter 99_II in 2026HTSRev24 matches the reviewed 2026HTSRev24'),
      "'2026HTSRev24' is already covered by chapter99SubchapterIISourceEdition or verifiedChapter99SubchapterIIEditions in src/services/chapter99/chapter99-context.ts.",
      expect.stringContaining('Chapter 99_III in 2026HTSRev24 matches the reviewed 2026HTSRev24'),
      "'2026HTSRev24' is already covered by chapter99SubchapterIIISourceEdition or verifiedChapter99SubchapterIIIEditions in src/services/chapter99/chapter99-context.ts.",
    ]);
    const source = 'https://hts.usitc.gov/reststop';
    expect(requests).toEqual([
      `${source}/file?release=2026HTSRev24&filename=Chapter%2099_II`,
      'wait 1000',
      `${source}/file?release=2026HTSRev24&filename=Chapter%2099_III`,
    ]);
  });

  it('diffs a Subchapter III page-count and final-heading change while still reporting Subchapter II match', async () => {
    const { documents, dependencies } = harness();
    documents.set('%PDF-III-23', schedule('III', 23, 535, '9903.94.69'));
    const result = await verifyReviews(chapter99Reviews, '2026HTSRev23', dependencies);
    expect(result.exitCode).toBe(1);
    expect(result.lines[0]).toContain(
      'Chapter 99_II in 2026HTSRev23 matches the reviewed 2026HTSRev24',
    );
    expect(result.lines[1]).toBe(
      "Add to verifiedChapter99SubchapterIIEditions in src/services/chapter99/chapter99-context.ts: '2026HTSRev23'",
    );
    expect(result.lines[2]).toContain(
      'Chapter 99_III in 2026HTSRev23 differs from the reviewed 2026HTSRev24 text; review it before adding the edition to verifiedChapter99SubchapterIIIEditions.',
    );
    expect(result.lines).toContain('-9903.96.03');
    expect(result.lines).toContain('+9903.94.69');
  });

  it('diffs a Subchapter II change while still reporting Subchapter III match', async () => {
    const { documents, dependencies } = harness();
    documents.set('%PDF-II-25', schedule('II', 25).replace('Article 165', 'Changed rate'));
    const result = await verifyReviews(chapter99Reviews, '2026HTSRev25', dependencies);
    expect(result.exitCode).toBe(1);
    expect(result.lines[0]).toContain('Chapter 99_II in 2026HTSRev25 differs');
    expect(result.lines).toContain('-Article 165');
    expect(result.lines).toContain('+Changed rate');
    expect(result.lines.at(-2)).toContain(
      'Chapter 99_III in 2026HTSRev25 matches the reviewed 2026HTSRev24',
    );
    expect(result.lines.at(-1)).toBe(
      "Add to verifiedChapter99SubchapterIIIEditions in src/services/chapter99/chapter99-context.ts: '2026HTSRev25'",
    );
  });

  it('diffs both schedules when both change without printing any Add to line', async () => {
    const { documents, dependencies } = harness();
    documents.set('%PDF-II-25', schedule('II', 25).replace('Article 165', 'Changed II'));
    documents.set('%PDF-III-25', schedule('III', 25).replace('Article 537', 'Changed III'));
    const result = await verifyReviews(chapter99Reviews, '2026HTSRev25', dependencies);
    expect(result.exitCode).toBe(1);
    expect(result.lines.join('\n')).toContain('Chapter 99_II in 2026HTSRev25 differs');
    expect(result.lines.join('\n')).toContain('Chapter 99_III in 2026HTSRev25 differs');
    expect(result.lines.join('\n')).not.toContain('Add to');
  });

  it.each([
    ['wrong subchapter', schedule('II', 25)],
    ['wrong edition', schedule('III', 24)],
    ['missing title', schedule('III', 25).replace('SUBCHAPTER III', 'SUBCHAPTER II')],
    ['duplicate page', schedule('III', 25).replace('99 - III - 21', '99 - III - 20')],
    [
      'notes-only last page',
      schedule('III', 25).replace(/Heading\/ Stat\.\n9903\.96\.03/, 'U.S. Notes'),
    ],
    ['missing heading on last page', schedule('III', 25).replace('9903.96.03', 'No heading line')],
    ['empty interior page', schedule('III', 25).replace('Heading/ Stat.\nArticle 427', 'XXII')],
    ['truncated single page', schedule('III', 25).split('\f')[0]!],
    ['empty', ''],
  ])('fails closed on target %s after a valid first schedule', async (_, body) => {
    const { documents, dependencies } = harness();
    documents.set('%PDF-III-25', body);
    await expect(verifyReviews(chapter99Reviews, undefined, dependencies)).rejects.toThrow(
      VerificationError,
    );
  });

  it.each([
    ['wrong reviewed page count', schedule('III', 24, 535, '9903.96.03')],
    ['missing reviewed final heading', schedule('III', 24, 539, '9903.96.04')],
  ])('still enforces exact baseline page count and final heading on %s', async (_, body) => {
    const { documents, dependencies } = harness();
    documents.set('%PDF-III-24', body);
    await expect(verifyReviews(chapter99Reviews, '2026HTSRev25', dependencies)).rejects.toThrow(
      VerificationError,
    );
  });

  it('rejects a change in current edition during the run before returning any coverage line', async () => {
    const { current, dependencies } = harness();
    current.mockReturnValueOnce(Response.json({ name: '2026HTSRev24' }));
    await expect(verifyReviews(chapter99Reviews, undefined, dependencies)).rejects.toThrow(
      /edition changed/,
    );
  });

  it('rejects an empty reviews list', async () => {
    const { dependencies } = harness();
    await expect(verifyReviews([], '2026HTSRev25', dependencies)).rejects.toThrow(
      VerificationError,
    );
  });

  it('prints independent review output and sets CLI exit codes 0, 1, and 2 through main', async () => {
    expect(chapter99Reviews).toEqual([chapter99SubchapterIIReview, chapter99SubchapterIIIReview]);
    const runCli = async (target: string | undefined, dependencies: VerifyDependencies) => {
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      const saved = process.exitCode;
      process.exitCode = undefined;
      try {
        await main(chapter99Reviews, target, dependencies);
        return { exitCode: process.exitCode, log: log.mock.calls.flat(), error: error.mock.calls };
      } finally {
        process.exitCode = saved;
        log.mockRestore();
        error.mockRestore();
      }
    };
    const matchRun = harness();
    const match = await runCli('2026HTSRev24', matchRun.dependencies);
    expect(match.exitCode).toBe(0);
    expect(match.error).toEqual([]);

    const diffRun = harness();
    diffRun.documents.set('%PDF-III-23', schedule('III', 23, 535, '9903.94.69'));
    const diff = await runCli('2026HTSRev23', diffRun.dependencies);
    expect(diff.exitCode).toBe(1);
    expect(diff.log.join('\n')).toContain('verifiedChapter99SubchapterIIEditions');
    expect(diff.log.join('\n')).toContain('Chapter 99_III in 2026HTSRev23 differs');

    const failRun = harness();
    failRun.documents.set('%PDF-III-23', '');
    const fail = await runCli('2026HTSRev23', failRun.dependencies);
    expect(fail.exitCode).toBe(2);
    expect(fail.log).toEqual([]);
    expect(fail.error).toHaveLength(1);
  });
});
