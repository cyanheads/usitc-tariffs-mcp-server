/**
 * @fileoverview Navigation by country name, independent of product and origin scope.
 * @module services/chapter99/country-headings
 */
import { isoCountryCodes } from '../reference/iso-countries.js';
import { PAGE_CAP } from '../tariffs/pagination.js';

const eu = new Set(
  'AT BE BG HR CY CZ DE DK EE ES FI FR GR HU IE IT LT LU LV MT NL PL PT RO SE SI SK'.split(' '),
);
// English territory names vary by ICU build (notably CN). Pin tariff spellings and aliases.
const spellings = new Map<string, string[]>([
  ['CD', ['Democratic Republic of the Congo', 'Democratic Republic of Congo']],
  ['CG', ['Republic of the Congo', 'Republic of Congo']],
  ['CI', ['Côte d’Ivoire', 'Côte d`Ivoire', "Côte d'Ivoire", "Cote d'Ivoire", 'Ivory Coast']],
  ['CN', ['China']],
  ['CV', ['Cape Verde', 'Cabo Verde']],
  ['CZ', ['Czechia', 'Czech Republic']],
  ['HK', ['Hong Kong']],
  [
    'KP',
    [
      'North Korea',
      'Democratic People’s Republic of Korea',
      "Democratic People's Republic of Korea",
    ],
  ],
  ['KR', ['South Korea', 'Republic of Korea']],
  ['LA', ['Laos', "Lao People's Democratic Republic"]],
  ['MM', ['Myanmar', 'Burma']],
  ['MO', ['Macao', 'Macau']],
  ['RU', ['Russia', 'Russian Federation']],
  ['TR', ['Turkey', 'Türkiye']],
  ['TW', ['Taiwan']],
  ['VN', ['Vietnam', 'Viet Nam']],
]);
const regions = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
const names = new Map<string, string[]>();
for (const code of isoCountryCodes) {
  const label = regions.of(code);
  const entries = spellings.get(code) ?? (label ? [label.replaceAll(' & ', ' and ')] : []);
  names.set(code, eu.has(code) ? [...entries, 'European Union'] : entries);
}

// Match longer names first so that e.g. Guinea-Bissau never contributes a Guinea hit.
const phrases = [...new Set([...names.values()].flat())].sort((a, b) => b.length - a.length);
const byName = new Map(phrases.map((name) => [name.toLowerCase(), name]));
const pattern = new RegExp(
  `(?<![\\p{L}\\p{M}\\p{N}])(?:${phrases.map(RegExp.escape).join('|')})(?![\\p{L}\\p{M}\\p{N}])`,
  'giu',
);

/** Count a phrase at most once per published description, including qualified mentions. */
export function countCountryNames(counts: Map<string, number>, description: string) {
  const seen = new Set<string>();
  for (const match of description.normalize().replaceAll(/\s+/g, ' ').matchAll(pattern)) {
    const name = byName.get(match[0].toLowerCase());
    if (name && !seen.has(name)) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
      seen.add(name);
    }
  }
}

/** Search can return other keyword matches. Counts describe only full names in the index. */
export function countryHeadings(counts: ReadonlyMap<string, number>, countryCode: string) {
  const entries = names.get(countryCode);
  if (!entries) throw new Error('Country headings require a validated ISO country code.');
  return entries.flatMap((name) => {
    const headingCount = counts.get(name);
    return headingCount
      ? [
          {
            name,
            headingCount,
            followUp: {
              tool: 'usitc_search_hts' as const,
              arguments: { query: name, codePrefix: '9903' as const, limit: PAGE_CAP },
            },
          },
        ]
      : [];
  });
}
