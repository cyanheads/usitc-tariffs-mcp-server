/**
 * @fileoverview Verify that both complete schedules must match before extending coverage.
 * @module tests/scripts/verify-chapter99.test
 */
import { describe, expect, it, vi } from 'vitest';
import { chapter99Review } from '../../scripts/verify-chapter99.js';
import {
  VerificationError,
  type VerifyDependencies,
  verifyPdfs,
} from '../../scripts/verify-pdfs.js';

function schedule(part: string, revision: number) {
  const pages = part === 'II' ? 167 : 539;
  const last = part === 'II' ? '9902.18.03' : '9903.96.03';
  return Array.from({ length: pages }, (_, i) => {
    const text = i === 0 ? `SUBCHAPTER ${part}` : i === pages - 1 ? last : `Article ${i}`;
    return `Harmonized Tariff Schedule of the United States Revision ${revision} (2026)\n99 - ${part} - ${i + 1}\n${text}\n\f`;
  }).join('');
}

function harness() {
  const requests: string[] = [];
  const documents = new Map<string, string>();
  for (const revision of [24, 25]) {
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
  it('paces every request and prints one entry only after both complete schedules match', async () => {
    const { requests, dependencies } = harness();
    const result = await verifyPdfs({ ...chapter99Review, editions: [] }, undefined, dependencies);
    expect(result.exitCode).toBe(0);
    expect(result.lines).toEqual([
      expect.stringContaining('Chapter 99_II in 2026HTSRev25 matches the reviewed 2026HTSRev24'),
      expect.stringContaining('Chapter 99_III in 2026HTSRev25 matches the reviewed 2026HTSRev24'),
      "Add to verifiedChapter99Editions in src/services/chapter99/chapter99-context.ts: '2026HTSRev25'",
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

  it.each(['II', 'III'])('diffs even a late non-heading change in %s', async (part) => {
    const { documents, dependencies } = harness();
    const article = part === 'II' ? 'Article 165' : 'Article 537';
    documents.set(`%PDF-${part}-25`, schedule(part, 25).replace(article, 'Changed rate'));
    const result = await verifyPdfs(chapter99Review, '2026HTSRev25', dependencies);
    expect(result.exitCode).toBe(1);
    expect(result.lines[0]).toContain(`Chapter 99_${part}`);
    expect(result.lines.slice(-2)).toEqual([`-${article}`, '+Changed rate']);
    expect(result.lines.join('\n')).not.toContain('Add to');
  });

  it.each([
    ['wrong subchapter', schedule('II', 25)],
    ['wrong edition', schedule('III', 24)],
    ['missing title', schedule('III', 25).replace('SUBCHAPTER III', 'SUBCHAPTER II')],
    ['duplicate page', schedule('III', 25).replace('99 - III - 21', '99 - III - 20')],
    ['missing last heading', schedule('III', 25).replace('9903.96.03', '')],
    ['empty interior page', schedule('III', 25).replace('Article 427', 'XXII')],
    ['truncated', schedule('III', 25).split('\f')[0]!],
    ['empty', ''],
  ])('fails closed on %s after a valid first schedule', async (_, body) => {
    const { documents, dependencies } = harness();
    documents.set('%PDF-III-25', body);
    await expect(verifyPdfs(chapter99Review, undefined, dependencies)).rejects.toThrow(
      VerificationError,
    );
  });

  it('rejects a change in current edition during the run', async () => {
    const { current, dependencies } = harness();
    current.mockReturnValueOnce(Response.json({ name: '2026HTSRev24' }));
    await expect(verifyPdfs(chapter99Review, undefined, dependencies)).rejects.toThrow(
      /edition changed/,
    );
  });
});
