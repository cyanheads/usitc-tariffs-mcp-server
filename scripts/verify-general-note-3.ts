#!/usr/bin/env bun
/**
 * @fileoverview Verify General Note 3 in the supplied edition or the current publication.
 * @module scripts/verify-general-note-3
 */
import { decoderSourceEdition, verifiedEditions } from '../src/services/reference/program-data.js';
import { main, type Review } from './verify-pdfs.js';

/** Official General Note 3 PDF for an edition. */
export function generalNote3PdfUrl(edition: string): string {
  return `https://hts.usitc.gov/reststop/file?release=${encodeURIComponent(edition)}&filename=General%20Note%203`;
}

/** Provenance for the country and SPI decoder. */
export const generalNote = {
  edition: decoderSourceEdition,
  editions: verifiedEditions,
  editionField: 'decoderSourceEdition',
  verifiedField: 'verifiedEditions',
  file: 'src/services/reference/program-data.ts',
  documents: [{ name: 'General Note 3', url: generalNote3PdfUrl }],
} satisfies Review;

if (import.meta.main) await main(generalNote, process.argv[2]);
