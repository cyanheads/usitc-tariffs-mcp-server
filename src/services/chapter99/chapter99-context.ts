/**
 * @fileoverview Edition-reviewed Chapter 99 schedule membership and navigational context.
 * @module services/chapter99/chapter99-context
 */
import type { NotePassage } from './chapter99-index.js';

/** Source of the reviewed Subchapter II heading set below. */
export const chapter99SubchapterIISourceEdition = '2026HTSRev24';

/** Add an edition only after scripts/verify-chapter99.ts matches the complete Chapter 99_II schedule. */
export const verifiedChapter99SubchapterIIEditions: readonly string[] = [];

/** Source of the reviewed Subchapter III heading set below. */
export const chapter99SubchapterIIISourceEdition = '2026HTSRev24';

/** Add an edition only after scripts/verify-chapter99.ts matches the complete Chapter 99_III schedule. */
export const verifiedChapter99SubchapterIIIEditions: readonly string[] = [];

/**
 * Inclusive runs of the last four digits in the heading columns of USITC Chapter 99_II
 * and Chapter 99_III, release 2026HTSRev24. To review a later edition, compare the
 * complete eight-digit sets from the changed schedule (1,655 and 651 here) with exportList.
 * The export alone lacks subchapter markers. Gaps in either source stay unassigned.
 */
const reviewed = new Map<string, 'II' | 'III'>();
function register(subchapter: 'II' | 'III', prefix: string, runs: string) {
  for (const run of runs.split(/\s+/)) {
    const start = Number(run.slice(0, 4));
    const end = Number(run.slice(-4));
    for (let n = start; n <= end; n++)
      reviewed.set(prefix + String(n).padStart(4, '0'), subchapter);
  }
}
register(
  'II',
  '9902',
  `0101-0199 0201-0217 0219-0276 0278-0297 0299 0301-0399 0401-0428 0430-0476
0478-0499 0501-0599 0601-0699 0701-0799 0801-0867 0869-0899 0901-0999 1001-1050 1052-1073
1075-1099 1101-1121 1123-1124 1126-1199 1201-1235 1237-1299 1301-1355 1357-1361 1363-1373
1380 1382-1399 1401-1499 1501-1518 1520-1528 1530-1559 1562-1564 1566-1599 1601-1697
1701-1765 1770-1799 1801-1803`,
);
register(
  'III',
  '9903',
  `0101-0105 0110-0116 0120-0134 0143-0190 0201-0291 0301-0316 0405 0410 0415
0420 0425 0430 0435 0440 0445 0450 0455 0460-0470 0501-0509 0520-0599 0601-0621 0804
0807-0811 0813-0815 0820-0826 1701-1710 1721-1733 1801-1810 1919-1923 2701-2715 4005 4010
4105 4110 4115 4120 4125 4130 4135 4140 4145 4501-4502 4505-4506 4521-4522 4525 4527 4529-4531
4540-4553 5200-5226 5301 5401-5402 5501 7401-7403 7405-7411 7601-7604 7620-7624 7901-7909
8201-8226 8567-8568 8801-8828 8833-8870 8901 8905 8907 8910 8913 8916 8919 8922 8925 8928
8931 8934 8937 8940 8943 8946 8949-8950 8952 8955 8957 8959 8961 8963 9008-9009 9101-9116
9210 9280 9401-9407 9431-9433 9440-9445 9450-9455 9460-9469 9601-9603`,
);

const EXPIRY = 'The provisions of this subchapter have expired.';

function verifiedII(release: string) {
  return (
    release === chapter99SubchapterIISourceEdition ||
    verifiedChapter99SubchapterIIEditions.includes(release)
  );
}

/**
 * Evaluate only rows on the returned page. Tariff views lack the notes feed, so only
 * the edition whose compiler text was reviewed can quote it without live evidence.
 */
export function suspensionNotices(
  notices: string[],
  release: string,
  codes: (string | undefined)[],
  context?: ReturnType<typeof chapter99Context>,
) {
  const selected = codes.filter((code): code is string => !!code?.startsWith('9902'));
  if (!selected.length) return notices;
  if (!verifiedII(release)) {
    // Indexed pages already carry the edition-specific unverified membership warning.
    return context
      ? notices
      : [
          ...notices,
          'Status of 9902 provisions is unchecked. Use usitc_check_additional_duties with view "unmapped" and a published base commodity code to read unscoped compiler notices.',
        ];
  }
  const hasExpiry = context
    ? context.expiry.length > 0
    : release === chapter99SubchapterIISourceEdition;
  const members = hasExpiry
    ? selected.filter((code) => reviewed.get(code.replaceAll('.', '')) === 'II').length
    : 0;
  const unchecked =
    'Status is unchecked for 9902 rows without verified Subchapter II membership and expiry text.';
  if (!members) return [...notices, unchecked];
  return [
    ...notices,
    `Subchapter II compiler’s note for verified 9902 headings: “${EXPIRY}” Published rates do not establish applicability.${members < selected.length ? ` ${unchecked}` : ''}`,
  ];
}

/** Only published headings in a verified subchapter can make its code-free notices reachable. */
export function chapter99Context(
  release: string,
  headings: ReadonlySet<string>,
  passages: readonly NotePassage[],
) {
  const verified = {
    II: verifiedII(release),
    III:
      release === chapter99SubchapterIIISourceEdition ||
      verifiedChapter99SubchapterIIIEditions.includes(release),
  };
  const subchapters = new Map<string, 'II' | 'III'>();
  for (const heading of headings) {
    const subchapter = reviewed.get(heading);
    if (subchapter && verified[subchapter]) subchapters.set(heading, subchapter);
  }
  const reachable: ReadonlySet<string> = new Set(subchapters.values());
  const unscoped: NotePassage[] = [];
  const notices = new Set<string>();
  const expiry: NotePassage[] = [];
  for (const passage of passages) {
    if (!passage.compilerNotice || passage.codeMentions.some((code) => !code.startsWith('99')))
      continue;
    if (!passage.codeMentions.length && passage.subchapter && reachable.has(passage.subchapter)) {
      notices.add(passage.noteId);
      // Editorial directions in III never qualify an individual candidate.
      if (passage.subchapter === 'II' && passage.text.includes(EXPIRY)) expiry.push(passage);
    } else unscoped.push(passage);
  }
  return { verified, headings, subchapters, notices, unscoped, expiry };
}
