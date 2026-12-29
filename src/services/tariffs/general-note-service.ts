/**
 * @fileoverview Edition-checked General Note extraction and whole-page continuation.
 * @module services/tariffs/general-note-service
 */
import type { Context } from '@cyanheads/mcp-ts-core';
import type { UsitcPdf, UsitcService } from '../usitc/usitc-service.js';
import { normalizeNoteFind, notePageMatches } from './general-note-search.js';
import { packPage, readCursor, shortDigest } from './pagination.js';

type Note = number | 'interpretation' | 'statistical';

function filename(note: Note): string {
  if (note === 'interpretation') return 'General Rules of Interpretation';
  if (note === 'statistical') return 'General Statistical Notes';
  return `General Note ${note}`;
}

/**
 * Some documents share a page with a neighboring note, and the running caption can
 * name either one. Check the actual titled provision instead of a footer or cross-reference.
 */
const titles = new Map<number, string>([
  [1, 'tariff treatment of imported goods'],
  [2, 'customs territory of the united states'],
  [3, 'rates of duty'],
  [4, 'products of countries designated beneficiary'],
  [5, 'automotive products'],
  [6, 'articles eligible for duty-free treatment'],
  [7, 'products of countries designated as beneficiary countries for purposes of the caribbean'],
  [8, 'united states-israel'],
  [9, 'united states-canada'],
  [10, 'products of the freely associated states'],
  [11, 'united states-mexico-canada'],
  [12, 'north american free trade agreement'],
  [13, 'pharmaceutical products'],
  [14, 'intermediate chemicals for dyes'],
  [15, 'exclusions'],
  [16, 'products of countries designated as beneficiary countries under the african'],
  [
    17,
    'products of countries designated as beneficiary countries under the united states-caribbean',
  ],
  [18, 'united states-jordan'],
  [25, 'united states-singapore'],
  [26, 'united states-chile'],
  [27, 'united states-morocco'],
  [28, 'united states-australia'],
  [29, 'dominican republic-central america'],
  [30, 'united states-bahrain'],
  [31, 'united states-oman'],
  [32, 'united states-peru'],
  [33, 'united states-korea'],
  [34, 'united states-colombia'],
  [35, 'united states-panama'],
  [36, 'trade agreement between the united states and japan'],
]);

function hasTitle(text: string, note: Note): boolean {
  const normalized = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‐‑–—]/gu, '-')
    .replace(/\s+/gu, ' ');
  if (typeof note !== 'number') return normalized.includes(filename(note).toLowerCase());
  const title = titles.get(note);
  return title !== undefined && new RegExp(`\\b${note}\\.? *${title}\\b`, 'u').test(normalized);
}

const runningHeader =
  /Harmonized Tariff Schedule of the United States(?: Revision (\d+))? \((\d{4})\)/gu;

/** Keep reading order including the printed heading, which can occur last in the text stream. */
async function readNote(pdf: UsitcPdf, note: Note, edition: string, signal: AbortSignal) {
  const pages: { page: number; text: string }[] = [];
  for (let page = 1; page <= pdf.numPages; page++) {
    signal.throwIfAborted();
    const { items } = await (await pdf.getPage(page)).getTextContent();
    let body = '';
    let lastX = -Infinity;
    for (const item of items) {
      if (!('str' in item)) continue;
      // A second column can restart to the left with no explicit line break.
      if (item.transform[4] < lastX && !body.endsWith('\n')) body += '\n';
      body += item.str;
      if (item.hasEOL) body += '\n';
      lastX = item.transform[4];
    }
    const text = body.trim();
    const normalized = text.replace(/\s+/gu, ' ');
    const headers = [...normalized.matchAll(runningHeader)];
    const header = headers[0];
    const content = normalized
      .replace(runningHeader, '')
      .replace('Annotated for Statistical Reporting Purposes', '')
      .trim();
    if (
      headers.length !== 1 ||
      !header ||
      edition !== `${header[2]}HTS${header[1] ? `Rev${header[1]}` : 'Basic'}` ||
      !content ||
      /^GN p\.\d+(?: [\w. -]+)?$/u.test(content)
    ) {
      throw new Error('Missing General Note text or wrong publication header.');
    }
    if (page === 1 && !hasTitle(text, note)) throw new Error('Unexpected General Note title.');
    pages.push({ page, text });
  }
  if (!pages.length) throw new Error('Empty General Note PDF.');
  return pages;
}

/** Filter the entire edition before selecting pages and preserving original PDF page numbers. */
export async function getGeneralNote(
  service: UsitcService,
  input: { note: Note; find?: string | undefined; limit: number; cursor?: string | undefined },
  ctx: Context,
) {
  const { note, limit } = input;
  const find = normalizeNoteFind(input.find);
  const args = { note, find, limit };
  const tool = 'usitc_get_general_note';
  const cursor = readCursor(input.cursor, tool, args);
  const { data, release, source, notices, digest } = await service.getPdf(
    filename(note),
    undefined,
    ctx,
    (pdf, edition, signal) => readNote(pdf, note, edition, signal),
  );
  const matches = notePageMatches(find);
  const items = data.filter(({ text }) => matches(text));
  return packPage({
    tool,
    args,
    edition: release.name,
    digest,
    snapshotId: `note:${note}:${shortDigest(digest)}`,
    items,
    limit,
    cursor,
    build: (selected, page) => ({
      release,
      source,
      notices,
      note,
      documentPages: data.length,
      items: selected,
      page,
    }),
  });
}
