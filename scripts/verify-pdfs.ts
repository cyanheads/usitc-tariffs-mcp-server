/**
 * @fileoverview Compare a complete set of edition PDFs before extending reviewed coverage.
 * @module scripts/verify-pdfs
 */
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { releaseRecordSchema } from '../src/services/usitc/types.js';
import { USITC_FORBIDDEN_HINT, usitcUserAgent } from '../src/services/usitc/user-agent.js';

const ORIGIN = 'https://hts.usitc.gov';
const REQUEST_GAP_MS = 1000;
const REQUEST_TIMEOUT_MS = 30_000;

/** One provenance decision covers every document in this list together. */
export interface Review {
  documents: readonly {
    name: string;
    url: (edition: string) => string;
    validatePage?: (body: string[], page: number, count: number) => void;
  }[];
  edition: string;
  editionField: string;
  editions: readonly string[];
  file: string;
  verifiedField: string;
}
/** pdftotext opens every page with this line; editions differ only in the revision number. */
const RUNNING_HEADER =
  /^Harmonized Tariff Schedule of the United States(?: Revision (\d+))? \((\d{4})\)$/;
const runFile = promisify(execFile);

/** An expected failure the CLI reports as a message rather than a stack trace. */
export class VerificationError extends Error {
  override name = 'VerificationError';
}

/** I/O the check performs; tests substitute all three to run without network or poppler. */
export interface VerifyDependencies {
  extract: (pdf: Uint8Array) => Promise<string>;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  wait: (ms: number) => Promise<void>;
}

/** Lines for the maintainer; exit code 0 when the text matches, 1 when it differs. */
interface VerifyResult {
  exitCode: 0 | 1;
  lines: string[];
}

/**
 * Body lines of a pdftotext extraction, whose pages each end with a form feed, after removing
 * each page's running header. A page without exactly one header, or an extraction without pages,
 * fails: two failed extractions must never compare equal.
 */
export function stripRunningHeaders(
  text: string,
  edition: string,
  validatePage?: Review['documents'][number]['validatePage'],
): string[] {
  const pages = text.split('\f');
  if (pages.at(-1) === '') pages.pop();
  if (pages.length === 0)
    throw new VerificationError(`The ${edition} extraction contains no pages.`);
  return pages.flatMap((page, index) => {
    const lines = page.split('\n');
    // A newline terminates its line, so a page ending in one has no further line.
    if (lines.at(-1) === '') lines.pop();
    const body = lines.filter((line) => !RUNNING_HEADER.test(line));
    const headers = lines.length - body.length;
    if (headers !== 1)
      throw new VerificationError(
        `Page ${index + 1} of the ${edition} extraction has ${headers} running headers; expected exactly one.`,
      );
    const header = lines[0]?.match(RUNNING_HEADER);
    if (!header || edition !== `${header[2]}HTS${header[1] ? `Rev${header[1]}` : 'Basic'}`)
      throw new VerificationError(`Page ${index + 1} does not open with the ${edition} header.`);
    if (
      !body.some((line) => line.trim() && line !== 'Annotated for Statistical Reporting Purposes')
    )
      throw new VerificationError(`Page ${index + 1} of ${edition} has no body text.`);
    validatePage?.(body, index + 1, pages.length);
    return body;
  });
}

/**
 * One unified-diff hunk spanning the first through the last differing line, numbered from 1
 * after header removal; empty when the bodies are identical.
 */
export function diffLines(reviewed: readonly string[], target: readonly string[]): string[] {
  let start = 0;
  while (start < reviewed.length && start < target.length && reviewed[start] === target[start])
    start++;
  if (start === reviewed.length && start === target.length) return [];
  let end = 0;
  while (
    end < reviewed.length - start &&
    end < target.length - start &&
    reviewed[reviewed.length - 1 - end] === target[target.length - 1 - end]
  )
    end++;
  const removed = reviewed.slice(start, reviewed.length - end);
  const added = target.slice(start, target.length - end);
  return [
    `@@ -${start + 1},${removed.length} +${start + 1},${added.length} @@`,
    ...removed.map((line) => `-${line}`),
    ...added.map((line) => `+${line}`),
  ];
}

async function requireSuccess(response: Response, message: string): Promise<void> {
  if (response.status === 200) return;
  await response.body?.cancel();
  throw new VerificationError(
    response.status === 403 ? `${message} ${USITC_FORBIDDEN_HINT}` : message,
  );
}

/** PDF bytes of a 200 response; another status or a body without the `%PDF-` signature fails. */
export async function readPdf(
  response: Response,
  edition: string,
  name: string,
): Promise<Uint8Array> {
  await requireSuccess(
    response,
    `USITC returned HTTP ${response.status} for ${name} in ${edition}.`,
  );
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-')
    throw new VerificationError(
      `USITC returned ${response.headers.get('content-type') ?? 'an untyped body'} instead of a PDF for ${name} in ${edition}.`,
    );
  return bytes;
}

/** Text of a PDF from poppler's pdftotext, so both editions go through the same extractor. */
export async function extractWithPdftotext(pdf: Uint8Array): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'usitc-review-'));
  try {
    const file = join(directory, 'source.pdf');
    const output = join(directory, 'body.txt');
    await writeFile(file, pdf);
    // The complete schedules exceed execFile's stdout buffer.
    const { stderr } = await runFile('pdftotext', ['-enc', 'UTF-8', file, output], {
      timeout: REQUEST_TIMEOUT_MS,
    });
    if (stderr.trim()) throw new VerificationError(`pdftotext reported: ${stderr.trim()}`);
    return await readFile(output, 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
      throw new VerificationError(
        'pdftotext was not found on PATH; install poppler (brew install poppler, or apt install poppler-utils).',
        { cause: error },
      );
    throw error;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/**
 * Compare complete PDF bodies in a single paced run. Never suggest coverage for
 * a subset of a review or for a moving current release.
 */
export async function verifyPdfs(
  review: Review,
  target: string | undefined,
  dependencies: VerifyDependencies,
): Promise<VerifyResult> {
  const userAgent = usitcUserAgent();
  let first = true;
  async function get(url: string) {
    if (!first) await dependencies.wait(REQUEST_GAP_MS);
    first = false;
    return dependencies.fetch(url, {
      ...(userAgent && { headers: { 'User-Agent': userAgent } }),
      redirect: 'manual',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  }
  async function currentRelease() {
    const response = await get(`${ORIGIN}/reststop/currentRelease`);
    await requireSuccess(response, `USITC currentRelease returned HTTP ${response.status}.`);
    return releaseRecordSchema.parse(await response.json()).name;
  }
  const edition = target ?? (await currentRelease());
  const matches: string[] = [];
  const differences: string[] = [];
  for (const { name, url, validatePage } of review.documents) {
    const reviewedPdf = await readPdf(await get(url(review.edition)), review.edition, name);
    const targetPdf = await readPdf(await get(url(edition)), edition, name);
    const reviewed = stripRunningHeaders(
      await dependencies.extract(reviewedPdf),
      review.edition,
      validatePage,
    );
    const current = stripRunningHeaders(
      await dependencies.extract(targetPdf),
      edition,
      validatePage,
    );
    const diff = diffLines(reviewed, current);
    if (diff.length) {
      differences.push(
        `${name} in ${edition} differs from the reviewed ${review.edition} text; review it before adding the edition to ${review.verifiedField}.`,
        `--- ${review.edition}`,
        `+++ ${edition}`,
      );
      for (const line of diff) differences.push(line);
    } else {
      matches.push(
        `${name} in ${edition} matches the reviewed ${review.edition} text (${current.length} body lines compared).`,
      );
    }
  }
  if (target === undefined && (await currentRelease()) !== edition)
    throw new VerificationError(
      'The current USITC edition changed during verification. Run the check again.',
    );
  if (differences.length) return { exitCode: 1, lines: differences };
  matches.push(
    edition === review.edition || review.editions.includes(edition)
      ? `'${edition}' is already covered by ${review.editionField} or ${review.verifiedField} in ${review.file}.`
      : `Add to ${review.verifiedField} in ${review.file}: '${edition}'`,
  );
  return { exitCode: 0, lines: matches };
}

/** CLI exits 0 for a match, 1 for a diff and 2 when the check could not run. */
export async function main(
  review: Review,
  target: string | undefined,
  dependencies: VerifyDependencies = { fetch, extract: extractWithPdftotext, wait: delay },
): Promise<void> {
  try {
    const result = await verifyPdfs(review, target, dependencies);
    for (const line of result.lines) console.log(line);
    process.exitCode = result.exitCode;
  } catch (error) {
    console.error(error instanceof VerificationError ? error.message : error);
    process.exitCode = 2;
  }
}
