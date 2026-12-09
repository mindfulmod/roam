// Fetches how expensive everyday spending is in each country next to the United States, from the
// World Bank (ICP purchasing power parities), into data/price-levels.json. check-data.mjs uses it
// to flag a city day cost that looks implausible for its country.
//
//   node scripts/fetch-price-levels.mjs
//
// Price level = PPP conversion factor for household consumption (PA.NUS.PRVT.PP, local money per
// international dollar) / official exchange rate (PA.NUS.FCRF, local money per US dollar), the most
// recent year that has both. 1.0 = US prices, 0.4 = everyday things cost about 40% of US prices.
// World Bank data is CC BY 4.0: https://datacatalog.worldbank.org/public-licenses
// Run by .github/workflows/price-levels.yml (the cloud sandbox cannot reach api.worldbank.org).
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'TandemRoads/2.0 (https://github.com/mindfulmod/roam)';
const API = 'https://api.worldbank.org/v2/country/all/indicator/';

// Our country names -> ISO3 codes the World Bank uses.
export const ISO = {
  Albania: 'ALB',
  Argentina: 'ARG',
  Armenia: 'ARM',
  Australia: 'AUS',
  Austria: 'AUT',
  Azerbaijan: 'AZE',
  Bahamas: 'BHS',
  Belgium: 'BEL',
  Belize: 'BLZ',
  Bhutan: 'BTN',
  Bolivia: 'BOL',
  'Bosnia and Herzegovina': 'BIH',
  Botswana: 'BWA',
  Brazil: 'BRA',
  Bulgaria: 'BGR',
  Cambodia: 'KHM',
  Canada: 'CAN',
  Chile: 'CHL',
  China: 'CHN',
  Colombia: 'COL',
  'Cook Islands': 'COK',
  'Costa Rica': 'CRI',
  Croatia: 'HRV',
  Cuba: 'CUB',
  Cyprus: 'CYP',
  Czechia: 'CZE',
  Denmark: 'DNK',
  'Dominican Republic': 'DOM',
  Ecuador: 'ECU',
  Egypt: 'EGY',
  Estonia: 'EST',
  Ethiopia: 'ETH',
  'Faroe Islands': 'FRO',
  Fiji: 'FJI',
  Finland: 'FIN',
  France: 'FRA',
  'French Polynesia': 'PYF',
  Georgia: 'GEO',
  Germany: 'DEU',
  Ghana: 'GHA',
  Greece: 'GRC',
  Guatemala: 'GTM',
  Honduras: 'HND',
  'Hong Kong SAR': 'HKG',
  Hungary: 'HUN',
  Iceland: 'ISL',
  India: 'IND',
  Indonesia: 'IDN',
  Iran: 'IRN',
  Iraq: 'IRQ',
  Ireland: 'IRL',
  'Israel and Palestine': 'ISR',
  Italy: 'ITA',
  Jamaica: 'JAM',
  Japan: 'JPN',
  Jordan: 'JOR',
  Kazakhstan: 'KAZ',
  Kenya: 'KEN',
  Laos: 'LAO',
  Latvia: 'LVA',
  Lithuania: 'LTU',
  'Macau (China)': 'MAC',
  Madagascar: 'MDG',
  Malaysia: 'MYS',
  Maldives: 'MDV',
  Malta: 'MLT',
  Mauritius: 'MUS',
  Mexico: 'MEX',
  Montenegro: 'MNE',
  Morocco: 'MAR',
  Namibia: 'NAM',
  Nepal: 'NPL',
  Netherlands: 'NLD',
  'New Zealand': 'NZL',
  Nicaragua: 'NIC',
  'North Macedonia': 'MKD',
  Norway: 'NOR',
  Oman: 'OMN',
  Panama: 'PAN',
  Paraguay: 'PRY',
  Peru: 'PER',
  Philippines: 'PHL',
  Poland: 'POL',
  Portugal: 'PRT',
  'Puerto Rico': 'PRI',
  Qatar: 'QAT',
  Romania: 'ROU',
  Rwanda: 'RWA',
  Samoa: 'WSM',
  'Saudi Arabia': 'SAU',
  Senegal: 'SEN',
  Serbia: 'SRB',
  Seychelles: 'SYC',
  Singapore: 'SGP',
  Slovakia: 'SVK',
  Slovenia: 'SVN',
  'South Africa': 'ZAF',
  'South Korea': 'KOR',
  Spain: 'ESP',
  'Sri Lanka': 'LKA',
  Sweden: 'SWE',
  Switzerland: 'CHE',
  Taiwan: 'TWN',
  Tanzania: 'TZA',
  Thailand: 'THA',
  Tunisia: 'TUN',
  Türkiye: 'TUR',
  Uganda: 'UGA',
  'United Arab Emirates': 'ARE',
  'United Kingdom': 'GBR',
  'United States': 'USA',
  Uruguay: 'URY',
  Uzbekistan: 'UZB',
  Vanuatu: 'VUT',
  Vietnam: 'VNM',
  Zimbabwe: 'ZWE',
};

async function series(code) {
  const url = `${API}${code}?format=json&per_page=20000&date=2017:2025`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${code}: HTTP ${res.status}`);
  const [, rows] = await res.json();
  const out = {};
  for (const r of rows || [])
    if (r.value !== null) (out[r.countryiso3code] ??= {})[r.date] = r.value;
  return out;
}

const ppp = await series('PA.NUS.PRVT.PP');
const fx = await series('PA.NUS.FCRF');
const prev = JSON.parse(
  await readFile(path.join(root, 'data/price-levels.json'), 'utf8').catch(() => '{}'),
);
const levels = {};
const missing = [];
for (const [name, iso] of Object.entries(ISO)) {
  const years = Object.keys(ppp[iso] || {})
    .filter((y) => fx[iso]?.[y])
    .sort();
  const y = years.at(-1);
  if (!y) {
    missing.push(name);
    continue;
  }
  levels[name] = { level: Math.round((ppp[iso][y] / fx[iso][y]) * 1000) / 1000, year: Number(y) };
}
const out = {
  about:
    'Everyday price level next to the United States (1 = US prices): World Bank PPP conversion factor for household consumption / official exchange rate, latest year with both. Used by check-data.mjs to flag implausible city day costs. Countries the World Bank does not cover (or where official rates are far from street rates) get a hand-set level in "manual", with the reason.',
  source: 'World Bank, World Development Indicators PA.NUS.PRVT.PP and PA.NUS.FCRF (CC BY 4.0)',
  url: 'https://data.worldbank.org/indicator/PA.NUS.PRVT.PP',
  fetched: new Date().toISOString().slice(0, 10),
  levels,
  manual: prev.manual || {},
  missing,
};
await writeFile(path.join(root, 'data/price-levels.json'), JSON.stringify(out, null, 2) + '\n');
console.log(`${Object.keys(levels).length} countries; missing: ${missing.join(', ') || 'none'}`);
