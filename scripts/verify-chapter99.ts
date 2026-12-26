#!/usr/bin/env bun
/**
 * @fileoverview Compare both Chapter 99 schedules with the edition used to assign headings.
 * @module scripts/verify-chapter99
 */
import {
  chapter99SourceEdition,
  verifiedChapter99Editions,
} from '../src/services/chapter99/chapter99-context.js';
import { main, type Review, VerificationError } from './verify-pdfs.js';

/** Every reviewed page has a numbered folio. A partial extraction cannot prove equivalence. */
function schedule(part: string, pages: number, finalHeading: string): Review['documents'][number] {
  const name = `Chapter 99_${part}`;
  return {
    name,
    url: (edition) =>
      `https://hts.usitc.gov/reststop/file?release=${encodeURIComponent(edition)}&filename=${encodeURIComponent(name)}`,
    validatePage(body, page, count) {
      const folio = body.find((line) => line.replaceAll(' ', '') === `99-${part}-${page}`);
      if (
        count !== pages ||
        !folio ||
        !body.some(
          (line) =>
            line.trim() &&
            line !== folio &&
            line !== 'XXII' &&
            line !== 'Annotated for Statistical Reporting Purposes',
        ) ||
        (page === 1 && !body.includes(`SUBCHAPTER ${part}`)) ||
        (page === pages && !body.includes(finalHeading))
      )
        throw new VerificationError(
          `Cannot confirm the complete ${pages}-page ${name} schedule at page ${page}. Review the PDF before extending coverage.`,
        );
    },
  };
}

/** The reviewed heading map is shared by both subchapters. */
export const chapter99Review: Review = {
  edition: chapter99SourceEdition,
  editions: verifiedChapter99Editions,
  editionField: 'chapter99SourceEdition',
  verifiedField: 'verifiedChapter99Editions',
  file: 'src/services/chapter99/chapter99-context.ts',
  documents: [schedule('II', 167, '9902.18.03'), schedule('III', 539, '9903.96.03')],
};

if (import.meta.main) await main(chapter99Review, process.argv[2]);
