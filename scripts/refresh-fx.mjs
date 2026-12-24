// Refreshes the exchange rates in data/fx.json (US dollars per one unit of each currency, the
// same shape as costs.json fx). Run weekly by .github/workflows/refresh-fx.yml.
//
//   node scripts/refresh-fx.mjs            # fetch, check, write data/fx.json
//   node scripts/refresh-fx.mjs --dry      # fetch and check, print, write nothing
//
// Sources, in order of trust (a currency takes the first one that has it):
//   1. Bank of Canada daily rates (Valet API). Free to reuse with credit to the Bank:
//      https://www.bankofcanada.ca/terms/
//   2. European Central Bank euro reference rates. Free to reuse with the source named:
//      https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/
//   3. Fixed pegs set by central banks (UAE dirham, Saudi riyal, ...), worked out from 1 or 2.
//   4. fawazahmed0 exchange-api (CC0, public domain), only for the currencies 1-3 lack (Vietnamese
//      dong, Kenyan shilling, ...). Checked against the Bank of Canada first; dropped if it disagrees.
// ExchangeRate-API's free endpoint is not used: its terms forbid redistributing the rates, and
// this repository is public.
//
// Safety: a rate that moved more than MAX_JUMP since last time is held at its fixed rate (and
// listed), so one bad feed can never put silly prices on a city page. If Bank of Canada and the
// ECB disagree, or neither answers, nothing is written. Currencies no source covers keep the
// fixed rate in costs.json, and the app says so. A real devaluation is held until a person puts the
// new rate in costs.json fx and fxHand; the next run then goes on from there.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'TandemRoads/2.0 (https://github.com/mindfulmod/roam)';
const MAX_JUMP = 0.35; // a week's move bigger than this is held for a person to look at
const OFFICIAL_AGREE = 0.03; // Bank of Canada vs ECB on the same currency
const COMMUNITY_AGREE = 0.05; // community feed vs Bank of Canada on the same currency

export const URLS = {
  boc: 'https://www.bankofcanada.ca/valet/observations/group/FX_RATES_DAILY/json?recent=5',
  ecb: 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml',
  community: [
    'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json',
    'https://latest.currency-api.pages.dev/v1/currencies/usd.min.json',
  ],
};

// Local units per US dollar, fixed by each central bank. [currency, per USD] or [currency, base, per base].
export const PEGS = [
  ['AED', 3.6725],
  ['SAR', 3.75],
  ['QAR', 3.64],
  ['OMR', 0.3845],
  ['BHD', 0.376],
  ['JOD', 0.709],
  ['MOP', 'HKD', 1.03],
  ['NAD', 'ZAR', 1],
  ['NPR', 'INR', 1.6],
  ['XPF', 'EUR', 119.332],
];

// Bank of Canada: series FXJPYCAD = Canadian dollars for one yen, newest observation last.
export function parseBoc(json) {
  const obs = (json?.observations || []).filter((o) => o?.FXUSDCAD?.v);
  const last = obs.at(-1);
  if (!last) return null;
  const cadPerUsd = Number(last.FXUSDCAD.v);
  const usd = { CAD: 1 / cadPerUsd };
  for (const [k, v] of Object.entries(last)) {
    const m = /^FX([A-Z]{3})CAD$/.exec(k);
    const n = Number(v?.v);
    if (m && n > 0) usd[m[1]] = n / cadPerUsd;
  }
  usd.USD = 1;
  return { date: last.d, usd };
}

// ECB: <Cube time='2026-12-04'> then <Cube currency='USD' rate='1.05'/> = units for one euro.
export function parseEcb(xml) {
  const date = /time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(xml || '')?.[1];
  const per = { EUR: 1 };
  for (const m of String(xml || '').matchAll(
    /currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g,
  ))
    per[m[1]] = Number(m[2]);
  if (!date || !per.USD) return null;
  const usd = {};
  for (const [k, v] of Object.entries(per)) if (v > 0) usd[k] = per.USD / v;
  return { date, usd };
}

// fawazahmed0: { date, usd: { eur: 0.95, jpy: 150, ... } } = units for one dollar.
export function parseCommunity(json) {
  if (!json?.usd || !json.date) return null;
  const usd = {};
  for (const [k, v] of Object.entries(json.usd))
    if (/^[a-z]{3}$/.test(k) && Number(v) > 0) usd[k.toUpperCase()] = 1 / Number(v);
  return { date: json.date, usd };
}

const off = (a, b) => Math.abs(a / b - 1);

// Pick a rate for every currency we need. Pure, so the tests can feed it made-up sources.
export function combine({ need, boc, ecb, community, prev = {} }) {
  if (!boc && !ecb) throw new Error('Neither the Bank of Canada nor the ECB answered.');
  const notes = [];
  if (boc && ecb) {
    for (const k of Object.keys(boc.usd))
      if (ecb.usd[k] && off(boc.usd[k], ecb.usd[k]) > OFFICIAL_AGREE)
        throw new Error(`Bank of Canada and ECB disagree on ${k}: ${boc.usd[k]} vs ${ecb.usd[k]}`);
  }
  // The community feed is only trusted if it matches the Bank of Canada where both have a rate.
  let comm = community;
  const ref = boc || ecb;
  if (comm) {
    const bad = Object.keys(ref.usd).filter(
      (k) => k !== 'USD' && comm.usd[k] && off(comm.usd[k], ref.usd[k]) > COMMUNITY_AGREE,
    );
    if (bad.length) {
      notes.push(`community feed dropped: disagrees on ${bad.join(', ')}`);
      comm = null;
    }
  }
  const rates = {},
    from = {},
    held = [];
  const pick = (k) => {
    if (boc?.usd[k]) return [boc.usd[k], 'boc'];
    if (ecb?.usd[k]) return [ecb.usd[k], 'ecb'];
    return null;
  };
  for (const k of need) {
    let got = pick(k);
    if (!got) {
      const peg = PEGS.find((p) => p[0] === k);
      if (peg) {
        if (peg.length === 2) got = [1 / peg[1], 'peg'];
        else {
          const base = pick(peg[1]);
          if (base) got = [base[0] / peg[2], 'peg'];
        }
      }
    }
    if (!got && comm?.usd[k]) got = [comm.usd[k], 'community'];
    if (!got) continue;
    const [v, src] = got;
    // Held: left out, so the app keeps the fixed costs.json rate and dates it honestly.
    if (prev[k] && off(v, prev[k]) > MAX_JUMP) {
      held.push(`${k} ${prev[k]} -> ${v}`);
      continue;
    }
    rates[k] = Number(v.toPrecision(4));
    from[k] = src;
  }
  const date = [boc?.date, ecb?.date].filter(Boolean).sort().at(-1);
  return { date, rates, from, held, notes };
}

async function get(url, as) {
  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return as === 'text' ? await r.text() : await r.json();
  } catch (e) {
    console.warn(`  ${url}: ${e.message}`);
    return null;
  }
}

async function main() {
  const dry = process.argv.includes('--dry');
  const costs = JSON.parse(await readFile(path.join(root, 'data/costs.json'), 'utf8'));
  const file = path.join(root, 'data/fx.json');
  const old = JSON.parse(await readFile(file, 'utf8').catch(() => '{}'));
  // A rate kept by hand (costs.json fxHand) is not asked for: the feeds have the wrong kind.
  const need = Object.keys(costs.fx).filter((k) => !costs.fxHand?.[k]?.keep);
  const boc = parseBoc(await get(URLS.boc));
  const ecb = parseEcb(await get(URLS.ecb, 'text'));
  let community = null;
  for (const u of URLS.community) if ((community = parseCommunity(await get(u)))) break;
  const prev = { ...costs.fx, ...(old.rates || {}) };
  const r = combine({ need, boc, ecb, community, prev });
  const missing = need.filter((k) => !r.rates[k]);
  console.log(`Rates as of ${r.date}: ${Object.keys(r.rates).length}/${need.length} currencies`);
  for (const s of ['boc', 'ecb', 'peg', 'community'])
    console.log(
      `  ${s}: ${
        Object.keys(r.from)
          .filter((k) => r.from[k] === s)
          .join(' ') || '-'
      }`,
    );
  if (missing.length) console.log(`  kept from November: ${missing.join(' ')}`);
  for (const n of r.notes) console.log(`  note: ${n}`);
  for (const h of r.held) console.log(`  HELD (moved over ${MAX_JUMP * 100}%): ${h}`);
  if (r.held.length && process.env.GITHUB_STEP_SUMMARY)
    await writeFile(process.env.GITHUB_STEP_SUMMARY, `Held rates: ${r.held.join('; ')}\n`, {
      flag: 'a',
    });
  // Same rates as last time (a weekend run, say): leave the file, so nothing is committed.
  if (old.asOf === r.date && JSON.stringify(old.rates) === JSON.stringify(r.rates)) {
    console.log('No change.');
    return;
  }
  const out = {
    about:
      'US dollars for one unit of each currency, refreshed weekly by scripts/refresh-fx.mjs. Overrides costs.json fx; a currency missing here keeps its fixed rate from costs.json.',
    asOf: r.date,
    rates: r.rates,
    from: r.from,
  };
  if (dry) return console.log(JSON.stringify(out, null, 2));
  await writeFile(file, JSON.stringify(out, null, 2) + '\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
