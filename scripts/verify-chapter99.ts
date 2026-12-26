#!/usr/bin/env bun
/**
 * @fileoverview Compare Chapter 99 Subchapter II and III schedules independently against their reviewed editions.
 * @module scripts/verify-chapter99
 */
import {
  chapter99SubchapterIIISourceEdition,
  chapter99SubchapterIISourceEdition,
  verifiedChapter99SubchapterIIEditions,
  verifiedChapter99SubchapterIIIEditions,
} from '../src/services/chapter99/chapter99-context.js';
import { main, type Review, VerificationError } from './verify-pdfs.js';

const SCHEDULE_HEADING = /^99\d{2}\.\d{2}\.\d{2}$/;

/** Every reviewed page has a numbered folio. A partial extraction cannot prove equivalence. */
function schedule(part: string, pages: number, finalHeading: string): Review['documents'][number] {
  const name = `Chapter 99_${part}`;
  return {
    name,
    url: (edition) =>
      `https://hts.usitc.gov/reststop/file?release=${encodeURIComponent(edition)}&filename=${encodeURIComponent(name)}`,
    validatePage(body, page, count, role) {
      const folio = body.find((line) => line.replaceAll(' ', '') === `99-${part}-${page}`);
      const hasBodyText = body.some(
        (line) =>
          line.trim() &&
          line !== folio &&
          line !== 'XXII' &&
          line !== 'Annotated for Statistical Reporting Purposes' &&
          line !== 'Heading/ Stat.',
      );
      const validTitle = page !== 1 || body.includes(`SUBCHAPTER ${part}`);
      const validLength = role === 'reviewed' ? count === pages : count > 1;
      const validEnd =
        page !== count ||
        (role === 'reviewed'
          ? body.includes(finalHeading)
          : body.includes('Heading/ Stat.') &&
            body.some((line) => SCHEDULE_HEADING.test(line.trim())));
      if (!validLength || !folio || !hasBodyText || !validTitle || !validEnd)
        throw new VerificationError(
          role === 'reviewed'
            ? `Cannot confirm the complete ${pages}-page ${name} schedule at page ${page}. Review the PDF before extending coverage.`
            : `Cannot confirm a complete ${name} schedule at page ${page} of ${count}. Review the PDF before extending coverage.`,
        );
    },
  };
}

/** Subchapter II provenance is verified independently of Subchapter III. */
export const chapter99SubchapterIIReview: Review = {
  edition: chapter99SubchapterIISourceEdition,
  editions: verifiedChapter99SubchapterIIEditions,
  editionField: 'chapter99SubchapterIISourceEdition',
  verifiedField: 'verifiedChapter99SubchapterIIEditions',
  file: 'src/services/chapter99/chapter99-context.ts',
  documents: [schedule('II', 167, '9902.18.03')],
};

/** Subchapter III provenance is verified independently of Subchapter II. */
export const chapter99SubchapterIIIReview: Review = {
  edition: chapter99SubchapterIIISourceEdition,
  editions: verifiedChapter99SubchapterIIIEditions,
  editionField: 'chapter99SubchapterIIISourceEdition',
  verifiedField: 'verifiedChapter99SubchapterIIIEditions',
  file: 'src/services/chapter99/chapter99-context.ts',
  documents: [schedule('III', 539, '9903.96.03')],
};

/** Both subchapter reviews run together under one paced currentRelease pre/post check. */
export const chapter99Reviews: readonly Review[] = [
  chapter99SubchapterIIReview,
  chapter99SubchapterIIIReview,
];

if (import.meta.main) await main(chapter99Reviews, process.argv[2]);
