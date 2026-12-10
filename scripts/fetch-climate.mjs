// Usual weather for every city, month by month, for the "Pack for this trip" list (src/pack.js).
// Writes data/climate.json. Run by .github/workflows/climate.yml (the cloud sandbox cannot reach
// these hosts).
//
//   node scripts/fetch-climate.mjs              # every city that has no entry yet
//   node scripts/fetch-climate.mjs --all        # every city again
//   node scripts/fetch-climate.mjs tokyo kyoto  # only these
//
// Source: NASA POWER daily point data (MERRA-2 reanalysis, CC BY 4.0,
// https://power.larc.nasa.gov/), ten whole years. We work the averages out ourselves from the
// daily values, so nothing hangs on how an averaged product defines "maximum":
//   hi  average daily high, °C        lo  average daily low, °C
//   wet average days a month with rain; replaced by a real rain gauge's days with 1 mm or more
//       where one is near (scripts/fetch-rain-days.mjs, run right after this). The grid drizzles
//       on too many days, so where no gauge is near we count its days over a higher line
//       (rain.gridMm in climate.json, by latitude band, worked out against the gauges).
//   mm  average rain a month, mm      rh  average humidity, %
// POWER's grid is about 50 km wide, so its ground can sit far above or below the city (Cusco,
// La Paz, a coast beside mountains). Temperatures are moved to the city's own height with the
// usual 6.5 °C per km, using Open-Meteo's elevation lookup (Copernicus 90 m terrain, free).
// A town in a valley below the grid's ground is warmed more gently (5 °C per km, at most 6 °C):
// cold air pools in valleys at night, and the full rate made Interlaken and Arequipa too warm.
// Some city points sit on a peak or in a park that people visit lower down; HEIGHT gives the
// height they stay at. Lima's grid takes in the warm desert inland while the city lives under a
// cold sea fog, so moving it would only make it worse.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'TandemRoads/2.0 (https://github.com/mindfulmod/roam)';
const START = 2015,
  END = 2024;
const LAPSE = 6.5; // °C per km, for a city above its grid's ground
const LAPSE_DOWN = 5; // °C per km, for a city below it
const MAX_WARM = 6;
const HEIGHT = { tenerife: 50, 'bora-bora': 5, sequoia: 1900 };
const KEEP_GRID = new Set(['lima']);
const OUT = 'data/climate.json';
const STEPS_OUT = 'seeds/climate/wet-steps.json';
// Lines (mm a day) at which the grid's rain days are counted, kept per city in STEPS_OUT so
// fetch-rain-days.mjs can pick the one that matches real gauges best.
export const WET_STEPS = [1, 2, 3, 4, 5, 6, 8, 10];
export const band = (lat) =>
  Math.abs(lat) < 23.5 ? 'tropics' : Math.abs(lat) < 40 ? 'warm' : 'cool';
const readJson = async (p) => JSON.parse(await readFile(path.join(root, p), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA } });
      if (r.ok) return await r.json();
      if (i >= tries || (r.status < 500 && r.status !== 429)) throw new Error(`${r.status} ${url}`);
    } catch (e) {
      if (i >= tries) throw e;
    }
    await sleep(3000 * i);
  }
}

// Ground height in metres for many points at once.
async function elevations(points) {
  const out = [];
  for (let i = 0; i < points.length; i += 100) {
    const part = points.slice(i, i + 100),
      q = (k) => part.map((p) => p[k].toFixed(4)).join(',');
    const j = await getJson(
      `https://api.open-meteo.com/v1/elevation?latitude=${q('lat')}&longitude=${q('lon')}`,
    );
    out.push(...j.elevation);
  }
  return out;
}

export function summarise(json, cityElev, wetMm = 1) {
  const p = json?.properties?.parameter,
    fill = json?.header?.fill_value ?? -999;
  if (!p?.T2M_MAX) throw new Error('no data');
  const gridElev = json.geometry?.coordinates?.[2];
  const drop = Number.isFinite(gridElev) && Number.isFinite(cityElev) ? gridElev - cityElev : 0;
  const shift = drop > 0 ? Math.min(MAX_WARM, (drop / 1000) * LAPSE_DOWN) : (drop / 1000) * LAPSE;
  const m = Array.from({ length: 12 }, () => ({
    hi: [],
    lo: [],
    mm: [],
    rh: [],
    days: 0,
    wet: 0,
    steps: WET_STEPS.map(() => 0),
  }));
  const years = new Set();
  for (const [day, hi] of Object.entries(p.T2M_MAX)) {
    const k = m[Number(day.slice(4, 6)) - 1],
      lo = p.T2M_MIN[day],
      mm = p.PRECTOTCORR[day],
      rh = p.RH2M?.[day];
    if (hi === fill || lo === fill || mm === fill) continue;
    years.add(day.slice(0, 4));
    k.hi.push(hi);
    k.lo.push(lo);
    k.mm.push(mm);
    if (rh != null && rh !== fill) k.rh.push(rh);
    k.days++;
    if (mm >= wetMm) k.wet++;
    WET_STEPS.forEach((t, i) => mm >= t && k.steps[i]++);
  }
  const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const DAYS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (m.some((k) => k.days < 200)) throw new Error('too few days');
  return {
    hi: m.map((k) => Math.round(avg(k.hi) + shift)),
    lo: m.map((k) => Math.round(avg(k.lo) + shift)),
    wet: m.map((k, i) => Math.round((k.wet / k.days) * DAYS[i])),
    mm: m.map((k, i) => Math.round(avg(k.mm) * DAYS[i])),
    rh: m.map((k) => (k.rh.length ? Math.round(avg(k.rh)) : null)),
    steps: WET_STEPS.map((_, i) => m.map((k, mo) => Math.round((k.steps[i] / k.days) * DAYS[mo]))),
    shift: Math.round(shift * 10) / 10,
    years: years.size,
  };
}

// One line per city keeps diffs readable. Keeps the rain-gauge notes (fetch-rain-days.mjs).
export async function writeClimate(data) {
  const sorted = {};
  for (const id of Object.keys(data.cities).sort()) sorted[id] = data.cities[id];
  data.cities = sorted;
  const body = Object.entries(sorted)
    .map(([id, v]) => `    ${JSON.stringify(id)}: ${JSON.stringify(v)}`)
    .join(',\n');
  const stations = data.rain?.stations || data.rainStations || {};
  const rain = data.rain
    ? `  "rain": ${JSON.stringify({ ...data.rain, stations: undefined })},\n  "rainStations": {\n${Object.entries(
        stations,
      )
        .map(([id, v]) => `    ${JSON.stringify(id)}: ${JSON.stringify(v)}`)
        .join(',\n')}\n  },\n`
    : '';
  await writeFile(
    path.join(root, OUT),
    `{\n  "source": ${JSON.stringify(data.source)},\n  "url": ${JSON.stringify(data.url)},\n  "period": ${JSON.stringify(data.period)},\n${rain}  "cities": {\n${body}\n  }\n}\n`,
  );
}

async function main() {
  const args = process.argv.slice(2),
    all = args.includes('--all'),
    only = args.filter((a) => !a.startsWith('--'));
  const meta = await readJson('data/meta.json');
  let data;
  try {
    data = await readJson(OUT);
  } catch {
    data = { source: '', period: '', cities: {} };
  }
  const ids = (only.length ? only : meta.cityOrder).filter(
    (id) => all || only.length || !data.cities[id],
  );
  const cities = [];
  for (const id of ids) {
    const c = await readJson(`data/cities/${id}.json`);
    cities.push({ id, lat: c.lat, lon: c.lon });
  }
  let steps = {};
  try {
    steps = await readJson(STEPS_OUT);
  } catch {}
  const gridMm = data.rain?.gridMm || {};
  console.log(`${cities.length} cities to fetch`);
  let elev = [];
  try {
    elev = await elevations(cities);
  } catch (e) {
    console.warn(`Elevation lookup failed (${e.message}); temperatures are left at grid height.`);
  }
  let done = 0,
    failed = [];
  const queue = cities.map((c, i) => ({
    ...c,
    elev: KEEP_GRID.has(c.id) ? NaN : (HEIGHT[c.id] ?? elev[i]),
  }));
  async function worker() {
    for (let c; (c = queue.shift()); ) {
      const url = `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M_MAX,T2M_MIN,PRECTOTCORR,RH2M&community=RE&longitude=${c.lon.toFixed(4)}&latitude=${c.lat.toFixed(4)}&start=${START}0101&end=${END}1231&format=JSON`;
      try {
        const s = summarise(await getJson(url), c.elev, gridMm[band(c.lat)] || 1);
        const { shift, years, steps: st, ...keep } = s;
        data.cities[c.id] = keep;
        steps[c.id] = st;
        if (Math.abs(shift) >= 3) console.log(`${c.id}: moved ${shift} °C to the city's height`);
      } catch (e) {
        failed.push(c.id);
        console.warn(`${c.id}: ${e.message}`);
      }
      if (++done % 25 === 0) console.log(`${done}/${cities.length}`);
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  data.source = 'NASA POWER daily data (MERRA-2), CC BY 4.0';
  data.url = 'https://power.larc.nasa.gov/';
  data.period = `${START}–${END}`;
  await writeClimate(data);
  const sortedSteps = Object.fromEntries(
    Object.keys(steps)
      .sort()
      .map((k) => [k, steps[k]]),
  );
  await writeFile(
    path.join(root, STEPS_OUT),
    `{\n${Object.entries(sortedSteps)
      .map(([id, v]) => `  ${JSON.stringify(id)}: ${JSON.stringify(v)}`)
      .join(',\n')}\n}\n`,
  );
  const sorted = data.cities;
  for (const id of ['tokyo', 'cusco', 'reykjavik', 'singapore'])
    if (sorted[id]) console.log(id, JSON.stringify(sorted[id]));
  console.log(
    `Wrote ${Object.keys(sorted).length} cities; ${failed.length} failed: ${failed.join(' ')}`,
  );
  if (failed.length > cities.length / 10) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
