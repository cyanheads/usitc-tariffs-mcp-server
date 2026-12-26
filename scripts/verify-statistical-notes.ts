#!/usr/bin/env bun
/**
 * @fileoverview Verify the complete General Statistical Notes PDF against its reviewed edition.
 * Run with an edition argument or omit it to check the current publication.
 * @module scripts/verify-statistical-notes
 */
import {
  statisticalNotesEdition,
  statisticalNotesUrl,
  verifiedStatisticalEditions,
} from '../src/services/reference/statistical-units.js';
import { main, type Review } from './verify-pdfs.js';

/** Statistical units are reviewed independently of the country and SPI decoder. */
export const statisticalNote = {
  edition: statisticalNotesEdition,
  editions: verifiedStatisticalEditions,
  editionField: 'statisticalNotesEdition',
  verifiedField: 'verifiedStatisticalEditions',
  file: 'src/services/reference/statistical-units.ts',
  documents: [{ name: 'General Statistical Notes', url: statisticalNotesUrl }],
} satisfies Review;

if (import.meta.main) await main(statisticalNote, process.argv[2]);
