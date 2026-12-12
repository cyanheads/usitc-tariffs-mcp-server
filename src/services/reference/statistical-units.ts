/**
 * @fileoverview General Statistical Note 4(d), GN pages 4–5. Symbols and meanings follow the
 * printed table, including its capitalization, chemical formulas and spelling.
 * @module services/reference/statistical-units
 */

/** Reviewed General Statistical Notes edition, independent of General Note 3 verification. */
export const statisticalNotesEdition = '2026HTSRev21';
/** Editions whose complete General Statistical Notes text matches the reviewed edition. */
export const verifiedStatisticalEditions: readonly string[] = [
  '2026HTSRev22',
  '2026HTSRev23',
  '2026HTSRev24',
];

/** Edition-specific official General Statistical Notes PDF. */
export function statisticalNotesUrl(edition: string): string {
  return `https://hts.usitc.gov/reststop/file?release=${encodeURIComponent(edition)}&filename=General%20Statistical%20Notes`;
}

/** The quantity symbols are indivisible. For example, W kg measures tungsten content. */
export const statisticalUnits = [
  ['A', 'Amperes'],
  ['Ag g', 'Silver content in grams'],
  ['Au g', 'Gold content in grams'],
  ['Co kg', 'Cobalt content in kilograms'],
  ['Cr kg', 'Chromium content in kilograms'],
  ['Cr2O3 t', 'Chromic oxide content in tons'],
  ['Cu kg', 'Copper content in kilograms'],
  ['Dz Pcs', 'Dozen Pieces'],
  ['GBq', 'gigabecquerels'],
  ['Ir g', 'Iridium content in grams'],
  ['ISRI', 'Institute of Scrap Recycling Industries'],
  ['Jwls.', 'Number of dutiable jewels'],
  ['kg amc', 'Anhydrous morphine content in kilograms'],
  ['kg msc', 'Milk solids content in kilograms'],
  ['kg ttl sug', 'Total sugars content in kilograms'],
  ['MBq', 'megabecquerels'],
  ['Mg kg', 'Magnesium content in kilograms'],
  ['Mn kg', 'Manganese content in kilograms'],
  ['Mo kg', 'Molybdenum content in kilograms'],
  ['MWh', 'Megawatt hours'],
  ['NaOh kg', 'Sodium hydroxide content in kilograms'],
  ['NaOH t', 'Sodium hydroxide content in tons'],
  ['NH3 t', 'Ammonia content in tons'],
  ['Ni kg', 'Nickel content in kilograms'],
  ['ode', 'ozone depletion equivalent'],
  ['Os g', 'Osmium content in grams'],
  ['Pb kg', 'Lead content in kilograms'],
  ['Pd g', 'Palladium content in grams'],
  ['Pt g', 'Platinum content in grams'],
  ['Rh g', 'Rhodium content in grams'],
  ['Ru g', 'Ruthemium content in grams'],
  ['Sb kg', 'Antimony content in kilograms'],
  ['Si kg', 'Silicon content in kilograms'],
  ['Sn t', 'Tin content in tons'],
  ['t dwb', 'Dry weight basis in tons'],
  ['t adw', 'Air dry weight in tons'],
  ['V kg', 'Vanadium content in kilograms'],
  ['V2O5 kg', 'Vanadium pentoxide content in kilograms'],
  ['W kg', 'Tungsten content in kilograms'],
  ['Zn kg', 'Zinc content in kilograms'],
  ['1000 m³', 'Thousand cubic meters'],
] as const;
