#!/usr/bin/env bun
/**
 * @fileoverview Verify the complete General Statistical Notes PDF against its reviewed edition.
 * Run with an edition argument or omit it to check the current publication.
 * @module scripts/verify-statistical-notes
 */
import { setTimeout as delay } from 'node:timers/promises';
import { extractWithPdftotext, main, statisticalNote } from './verify-general-note-3.js';

await main(process.argv[2], { fetch, extract: extractWithPdftotext, wait: delay }, statisticalNote);
