/**
 * @fileoverview Reviewed General Note 3(b) country list, 3(c)(i) symbols and 3(g) abbreviations.
 * @module services/reference/program-data
 */

/** Edition of the reviewed General Note 3 PDF; never relabel this with the live edition. */
export const decoderSourceEdition = '2026HTSRev21';
/**
 * Editions whose General Note 3 text `scripts/verify-general-note-3.ts` found identical to the
 * reviewed edition apart from the running header. Their GN3(b) listing is reported from the
 * reviewed source, which keeps its own edition, citation and URL.
 */
export const verifiedEditions: readonly string[] = ['2026HTSRev22', '2026HTSRev23', '2026HTSRev24'];
/** Pinned official source; GN page 4 lists Column 2 countries, pages 4–5 symbols, pages 7–8 abbreviations. */
export const generalNote3Url =
  'https://hts.usitc.gov/reststop/file?release=2026HTSRev21&filename=General%20Note%203';
/** Legal requirements remain unresolved even for a recognized program symbol. */
export const qualificationNotice =
  'Program identification does not establish origin qualification, product eligibility, quota status, program availability or the legally applicable rate.';

/** Complete GN3(b), GN page 4 list, mapped to assigned ISO 3166-1 alpha-2 identifiers. */
export const column2Countries = [
  ['BY', 'Republic of Belarus'],
  ['CU', 'Cuba'],
  ['KP', 'North Korea'],
  ['RU', 'Russian Federation'],
] as const;

/** Reviewed symbols and dedicated General Notes from the HTS contents. NP has no dedicated note. */
export const programNames = [
  ['A', 'Generalized System of Preferences', 4],
  ['A*', 'Generalized System of Preferences', 4],
  ['A+', 'Generalized System of Preferences', 4],
  ['AU', 'United States-Australia Free Trade Agreement', 28],
  ['B', 'Automotive Products Trade Act', 5],
  ['BH', 'United States-Bahrain Free Trade Agreement Implementation Act', 30],
  ['C', 'Agreement on Trade in Civil Aircraft', 6],
  ['CL', 'United States-Chile Free Trade Agreement', 26],
  ['D', 'African Growth and Opportunity Act', 16],
  ['E', 'Caribbean Basin Economic Recovery Act', 7],
  ['E*', 'Caribbean Basin Economic Recovery Act', 7],
  ['IL', 'United States-Israel Free Trade Area', 8],
  ['JO', 'United States-Jordan Free Trade Area Implementation Act', 18],
  ['JP', 'Trade Agreement Between the United States and Japan', 36],
  ['K', 'Agreement on Trade in Pharmaceutical Products', 13],
  [
    'P',
    'Dominican Republic-Central America-United States Free Trade Agreement Implementation Act',
    29,
  ],
  [
    'P+',
    'Dominican Republic-Central America-United States Free Trade Agreement Implementation Act',
    29,
  ],
  ['L', 'Uruguay Round Concessions on Intermediate Chemicals for Dyes', 14],
  ['R', 'United States-Caribbean Basin Trade Partnership Act', 17],
  ['MA', 'United States-Morocco Free Trade Agreement Implementation Act', 27],
  ['SG', 'United States-Singapore Free Trade Agreement', 25],
  ['OM', 'United States-Oman Free Trade Agreement Implementation Act', 31],
  ['PE', 'United States-Peru Trade Promotion Agreement Implementation Act', 32],
  ['KR', 'United States-Korea Free Trade Agreement Implementation Act', 33],
  ['CO', 'United States-Colombia Trade Promotion Agreement Implementation Act', 34],
  ['PA', 'United States-Panama Trade Promotion Agreement Implementation Act', 35],
  ['NP', 'Nepal Preference Program', null],
  ['S', 'United States-Mexico-Canada Agreement', 11],
  ['S+', 'United States-Mexico-Canada Agreement', 11],
] as const;

/** GN3(g) abbreviations; published spelling and capitalization are preserved. */
export const quantityUnitNames = [
  ['$', 'dollars'],
  ['¢', 'cents'],
  ['%', 'percent ad valorem'],
  ['+', 'plus'],
  ['/', 'per'],
  ['°', 'degrees'],
  ['AC', 'alternating current'],
  ['ASTM', 'American Society for Testing Materials'],
  ['bbl', 'barrels'],
  ['C', 'Celcius'],
  ['cc', 'cubic centimeters'],
  ['cu.', 'cubic'],
  ['cg', 'centigrams'],
  ['cm', 'centimeters'],
  ['cm²', 'square centimeters'],
  ['cm³', 'cubic centimeters'],
  ['cy', 'clean yield'],
  ['d', 'Denier'],
  ['DC', 'direct current'],
  ['doz.', 'Dozens'],
  ['g', 'grams'],
  ['G.V.W.', 'gross vehicle weight'],
  ['I.R.C.', 'Internal Revenue Code'],
  ['kcal', 'kilocalories'],
  ['kg', 'kilograms'],
  ['kHz', 'kilohertz'],
  ['kN', 'kilonewtons'],
  ['kVA', 'kilovolt-amperes'],
  ['kvar', 'kilovolt-amperes reactive'],
  ['kW', 'kilowatts'],
  ['kWH', 'kilowatt-hours'],
  ['lin', 'linear'],
  ['m', 'meter'],
  ['Mbq', 'megabecquerel'],
  ['mc', 'millicuries'],
  ['mg', 'milligrams'],
  ['MHz', 'megahertz'],
  ['ml', 'milliliters'],
  ['mm', 'millimeters'],
  ['MPa', 'megapascals'],
  ['m²', 'square meters'],
  ['m³', 'cubic meters'],
  ['No.', 'number'],
  ['ode', 'ozone depletion equivalent'],
  ['pcs', 'pieces'],
  ['pf.', 'proof'],
  ['prs.', 'pairs'],
  ['r.p.m.', 'revolutions per minute'],
  ['sbe', 'standard brick equivalent'],
  ['SME', 'square meters equivalent'],
  ['t', 'metric tons'],
  ['V', 'volts'],
  ['W', 'watts'],
  ['wt.', 'weight'],
] as const;
