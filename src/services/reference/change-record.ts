/**
 * @fileoverview Extract the USITC Change Record table in published order, retaining cell wraps.
 * @module services/reference/change-record
 */
import { getResolvedPDFJS } from 'unpdf';
import type { UsitcPdf } from '../usitc/usitc-service.js';

interface Fragment {
  right: number;
  text: string;
  x: number;
  y: number;
}
type Line = [Fragment, ...Fragment[]];
/** One complete published row. The Edition column appears in cumulative records. */
export interface Change {
  effectiveDate: string;
  item: string;
  kind: 'change';
  nature: string;
  revision?: string;
  source: string;
}

function joinLine(parts: Fragment[]): string {
  let text = '';
  let right = Number.POSITIVE_INFINITY;
  for (const part of parts) {
    if (part.x - right > 1) text += ' ';
    text += part.text;
    right = part.right;
  }
  return text;
}

/** Opaque release keys from https://www.usitc.gov/harmonized_tariff_information/hts/archive/list?page=7 */
const legacyEditions = new Map([
  ['NTE', '2017HTSARev1'],
  ['basicCorrections2', '2017HTSABasic'],
  ['Chapter99', '2016HTSASupplement'],
  ['chapter98', '2016HTSABasic'],
  ['Presproc', '2015HTSARev2'],
  ['SeptemberRelease', '2015HTSARev1'],
]);

function verifyTitle(lines: string[], edition: string): void {
  const title = lines.join(' ');
  // The archive labels e.g. 2020HTSARev14c "2020 HTSA Revision 14".
  const identity =
    /^(\d{4})(?:HTSA?)?(Basic|Prelim(?:inary)?|Supplement)?(?:Rev(?:ision)?(\d+(?:_\d+)?))?(?:Edition|[a-z])?$/i.exec(
      legacyEditions.get(edition) ?? edition,
    );
  const labels = title.matchAll(
    /\((\d{4})(?: (Basic|Preliminary|Supplement))?(?: (?:and )?Revision (\d+(?:\.\d+)?))?(?: Edition)?\)/gi,
  );
  const series = identity?.[2]?.toLowerCase().replace(/^prelim$/, 'preliminary') ?? 'basic';
  const revision = identity?.[3]?.replaceAll('_', '.');
  let verified = false;
  for (const named of labels) {
    if (
      !identity ||
      (!identity[2] && !identity[3]) ||
      identity[1] !== named[1] ||
      series !== (named[2]?.toLowerCase() ?? 'basic') ||
      revision !== named[3]
    )
      throw new Error('Mismatched Change Record edition.');
    verified = true;
  }
  if (!verified || !lines.some((line) => /^change record(?:\s*\([^()]+\))?$/i.test(line)))
    throw new Error('Wrong Change Record title or edition.');
}

/**
 * The Basic edition has no horizontal rules between body rows. Word exports each
 * cell with its own clipping rectangle, including the cells spanning several baselines.
 * Use those rectangles where present, and column headings for unruled text.
 */
async function tableGrid(page: Awaited<ReturnType<UsitcPdf['getPage']>>, header: Line) {
  const { OPS } = await getResolvedPDFJS();
  const ops = await page.getOperatorList();
  const columns = new Set<number>();
  const rows = new Set<number>();
  const first = header[0];
  for (const [index, op] of ops.fnArray.entries()) {
    if (op !== OPS.constructPath) continue;
    const path: unknown = ops.argsArray[index];
    if (!Array.isArray(path) || path[0] !== OPS.endPath || !(path[2] instanceof Float32Array))
      continue;
    const [left, bottom, right, top] = path[2];
    if (left === undefined || bottom === undefined || right === undefined || top === undefined)
      throw new Error('Malformed Change Record cell.');
    if (bottom < first.y && top > first.y) columns.add(left);
    if (left <= first.x && right > first.x && top < first.y) rows.add(top);
  }
  const boundaries = [...columns].sort((a, b) => a - b);
  if (boundaries.length === 0) {
    const centers = header.map(({ x, right }) => (x + right) / 2);
    for (const [index, center] of centers.entries()) {
      const previous = centers[index - 1];
      boundaries.push(previous === undefined ? 0 : (previous + center) / 2);
    }
  }
  if (boundaries.length !== header.length) throw new Error('Unrecognized Change Record columns.');
  return { boundaries, tops: [...rows].sort((a, b) => b - a) };
}

function readCells(parts: Fragment[], boundaries: number[]) {
  const cells: Fragment[][] = boundaries.map(() => []);
  for (const part of parts) {
    const index = boundaries.findLastIndex((left) => left <= (part.x + part.right) / 2);
    const cell = cells[index];
    if (!cell) throw new Error('Text outside the Change Record columns.');
    cell.push(part);
  }
  return cells.map(joinLine);
}

/** Refuse a partial or unidentifiable record rather than reporting a smaller total. */
export async function parseChangeRecord(pdf: UsitcPdf, edition: string, signal: AbortSignal) {
  const items: Change[] = [];
  const notices: string[] = [];
  let columns: number | undefined;
  let current: string[] | undefined;
  function finish() {
    if (!current) return;
    const [item, nature, effectiveDate, source, revision] = current;
    if (!item || !nature || !effectiveDate || !source || (columns === 5 && !revision))
      throw new Error('Incomplete Change Record row.');
    items.push({
      kind: 'change',
      item,
      nature,
      effectiveDate,
      source,
      ...(revision && { revision }),
    });
    current = undefined;
  }

  for (let number = 1; number <= pdf.numPages; number++) {
    signal.throwIfAborted();
    const page = await pdf.getPage(number);
    const content = await page.getTextContent();
    const parts: Fragment[] = [];
    for (const part of content.items) {
      if (!('str' in part)) continue;
      const fragment = part.str.trim();
      if (!fragment) continue;
      const x = part.transform[4];
      const y = part.transform[5];
      if (!Number.isFinite(x) || !Number.isFinite(y) || fragment.includes('�'))
        throw new Error('Unreadable Change Record text.');
      parts.push({ x, y, right: x + part.width, text: fragment });
    }
    const lines: Line[] = [];
    for (const part of parts.sort((a, b) => b.y - a.y)) {
      const line = lines.at(-1);
      if (line && line[0].y - part.y < 2) line.push(part);
      else lines.push([part]);
    }
    for (const line of lines) line.sort((a, b) => a.x - b.x);
    const text = lines.map(joinLine);
    const term = text.findIndex((line) => /^term meaning$/i.test(line));
    if (term >= 0) {
      if (
        number !== pdf.numPages ||
        term === text.length - 1 ||
        lines.slice(term + 1).some((line) => line.length > 2 || /^\d/.test(line[0].text))
      )
        throw new Error('Unexpected Change Record glossary.');
      lines.length = text.length = term;
      if (!term) break;
    }
    const index = text.findIndex((line) =>
      /^item changed nature of change effective date source(?: edition)?$/i.test(line),
    );
    const header = lines[index];
    if (!header) throw new Error('Missing Change Record column headings.');
    const count = / edition$/i.test(joinLine(header)) ? 5 : 4;
    if (header.length !== count || (columns !== undefined && count !== columns))
      throw new Error('Inconsistent Change Record columns.');
    columns = count;
    if (number === 1) {
      const title = text.findIndex((line) => /^change record\b/i.test(line));
      verifyTitle(text.slice(0, title + 1), edition);
      const scope = text.slice(title + 1, index).join(' ');
      if (!scope) throw new Error('Missing Change Record scope.');
      notices.push(scope);
    } else if (index !== 0) {
      verifyTitle(text.slice(0, index), edition);
    }
    const { boundaries, tops } = await tableGrid(page, header);
    let row = -1;
    if (index + 1 === lines.length) throw new Error('Empty Change Record page.');
    for (const [i, line] of lines.slice(index + 1).entries()) {
      const cells = readCells(line, boundaries);
      const previous = row;
      while ((tops[row + 1] ?? -Infinity) > line[0].y) row++;
      if (tops.length && (row < 0 || row > previous + 1))
        throw new Error('Missing Change Record row.');
      // Without a cell rectangle, a fresh tariff number is never a continuation.
      const continuation =
        !cells[2] && !cells[3] && !cells[4] && (!cells[0] || (!cells[1] && !/^\d/.test(cells[0])));
      if (
        current &&
        ((tops.length && previous === row) || (continuation && (!tops.length || i === 0)))
      ) {
        for (const [column, value] of cells.entries()) {
          if (value) current[column] = current[column] ? `${current[column]} ${value}` : value;
        }
      } else {
        finish();
        current = cells;
      }
    }
    if (row + 1 !== tops.length) throw new Error('Missing final Change Record row.');
  }
  finish();
  if (!items.length) throw new Error('Incomplete Change Record.');
  return { items, notices };
}
