// Rain days a month from real weather stations, for data/climate.json (src/pack.js, compare.js).
// Run by .github/workflows/climate.yml right after scripts/fetch-climate.mjs (the cloud sandbox
// cannot reach NOAA).
//
//   node scripts/fetch-rain-days.mjs              # cities with no station checked yet
//   node scripts/fetch-rain-days.mjs --all        # every city again, and calibrate the fallback
//   node scripts/fetch-rain-days.mjs tokyo kyoto  # only these
//
// A blank rain reading on a day with a temperature reading is read as dry when the station
// otherwise has too few whole months (see stationMonths), checked against the grid's year of
// rain below.
// Why: NASA POWER's grid (MERRA-2 reanalysis) drizzles a little on far too many days, so
// counting its days with 1 mm or more gave Tokyo 18 rain days in July where the Japan
// Meteorological Agency counts about 12. Weather services count a "rain day" as 1 mm or more
// at a rain gauge, so we do the same with the gauge itself:
//   NOAA GHCN-Daily (https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily,
//   free to use), the nearest station within MAX_KM that has at least MIN_YEARS good years for
//   every month in FIRST..LAST. A month-year counts when 80% of its days have a reading without a
//   quality flag. We take both the rain days (>= 1 mm) and the rain total from it.
// Cities with no such station keep NASA POWER, counted at a higher line that best matches the
// stations in the same latitude band (worked out here with --all, saved as rain.gridMm, and
// used by fetch-climate.mjs for new cities).
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { band, writeClimate, WET_STEPS } from './fetch-climate.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'TandemRoads/2.0 (https://github.com/mindfulmod/roam)';
const GHCN = 'https://www.ncei.noaa.gov/pub/data/ghcn/daily';
const ACCESS = 'https://www.ncei.noaa.gov/data/global-historical-climatology-network-daily/access';
const FIRST = 1995,
  LAST = 2024,
  MAX_KM = 40,
  MIN_YEARS = 8;
const DAYS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const readJson = async (p) => JSON.parse(await readFile(path.join(root, p), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getText(url, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA } });
      if (r.ok) return await r.text();
      if (r.status === 404) return null;
      if (i >= tries || (r.status < 500 && r.status !== 429)) throw new Error(`${r.status} ${url}`);
    } catch (e) {
      if (i >= tries) throw e;
    }
    await sleep(3000 * i);
  }
}

export function km(a, b) {
  const R = 6371,
    r = Math.PI / 180,
    dLat = (b.lat - a.lat) * r,
    dLon = (b.lon - a.lon) * r;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Stations that measured rain through the whole period: [{id, lat, lon, name}].
export function rainStations(stationsTxt, inventoryTxt) {
  const ok = new Set();
  for (const l of inventoryTxt.split('\n')) {
    if (l.slice(31, 35) !== 'PRCP') continue;
    const first = Number(l.slice(36, 40)),
      last = Number(l.slice(41, 45));
    if (first <= LAST - MIN_YEARS - 2 && last >= LAST - 3) ok.add(l.slice(0, 11));
  }
  const out = [];
  for (const l of stationsTxt.split('\n')) {
    const id = l.slice(0, 11);
    if (!ok.has(id)) continue;
    out.push({
      id,
      lat: Number(l.slice(12, 20)),
      lon: Number(l.slice(21, 30)),
      name: l.slice(41, 71).trim(),
    });
  }
  return out;
}

// One CSV line, with quoted fields that hold commas.
function cells(line) {
  const out = [];
  let cur = '',
    q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') q = !q;
    else if (ch === ',' && !q) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

// GHCN-Daily access CSV -> {wet[12], mm[12], years[12]} or null when too thin.
// PRCP is in tenths of a mm; a reading with a quality flag is dropped; "T" (trace) is 0.
// With fill, a day that has a temperature reading but no rain reading counts as dry: stations
// whose records come from daily weather reports (GSOD) often leave a dry day blank.
export function stationMonths(csv, fill = false) {
  const lines = csv.split('\n'),
    head = cells(lines[0]);
  const iDate = head.indexOf('DATE'),
    iP = head.indexOf('PRCP'),
    iA = head.indexOf('PRCP_ATTRIBUTES'),
    iT = ['TMAX', 'TMIN', 'TAVG'].map((k) => head.indexOf(k)).filter((i) => i >= 0);
  if (iDate < 0 || iP < 0) return null;
  const my = new Map(); // "YYYY-MM" -> {n, wet, tenths}
  for (let k = 1; k < lines.length; k++) {
    if (!lines[k]) continue;
    const c = cells(lines[k]),
      date = c[iDate],
      y = Number(date.slice(0, 4));
    if (y < FIRST || y > LAST) continue;
    let v;
    if (c[iP] === '') {
      if (!fill || !iT.some((i) => c[i])) continue;
      v = 0;
    } else {
      const attr = (c[iA] || '').split(',');
      if (attr[1] && attr[1].trim()) continue;
      v = Number(c[iP]);
    }
    if (!Number.isFinite(v) || v < 0) continue;
    const key = date.slice(0, 7),
      s = my.get(key) || { n: 0, wet: 0, tenths: 0 };
    s.n++;
    s.tenths += v;
    if (v >= 10) s.wet++;
    my.set(key, s);
  }
  const m = Array.from({ length: 12 }, () => ({ wet: [], mm: [] }));
  for (const [key, s] of my) {
    const i = Number(key.slice(5, 7)) - 1;
    if (s.n < DAYS[i] * 0.8) continue;
    m[i].wet.push((s.wet / s.n) * DAYS[i]);
    m[i].mm.push((s.tenths / 10 / s.n) * DAYS[i]);
  }
  if (m.some((k) => k.wet.length < MIN_YEARS)) return null;
  const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  return {
    wet: m.map((k) => Math.round(avg(k.wet))),
    mm: m.map((k) => Math.round(avg(k.mm))),
    years: Math.min(...m.map((k) => k.wet.length)),
  };
}

// The line (mm) on the grid's daily rain that best matches the stations' rain days, per band.
export function calibrate(pairs) {
  const out = {},
    report = {};
  for (const b of ['tropics', 'warm', 'cool']) {
    const ps = pairs.filter((p) => p.band === b);
    if (ps.length < 10) continue;
    let best = null;
    for (const [i, mm] of WET_STEPS.entries()) {
      let err = 0,
        n = 0;
      for (const p of ps)
        for (let mo = 0; mo < 12; mo++) {
          err += Math.abs(p.grid[i][mo] - p.station[mo]);
          n++;
        }
      const e = err / n;
      report[`${b} ${mm} mm`] = Math.round(e * 10) / 10;
      if (!best || e < best.e) best = { mm, e };
    }
    out[b] = best.mm;
  }
  return { gridMm: out, report };
}

async function main() {
  const args = process.argv.slice(2),
    all = args.includes('--all'),
    only = args.filter((a) => !a.startsWith('--'));
  const meta = await readJson('data/meta.json'),
    data = await readJson('data/climate.json');
  data.rain = data.rain || {};
  const known = data.rainStations || {};
  let steps = {};
  try {
    steps = await readJson('seeds/climate/wet-steps.json');
  } catch {}
  const ids = (only.length ? only : meta.cityOrder).filter(
    (id) => all || only.length || !(id in known),
  );
  console.log('Loading the GHCN-Daily station list');
  const list = rainStations(
    await getText(`${GHCN}/ghcnd-stations.txt`),
    await getText(`${GHCN}/ghcnd-inventory.txt`),
  );
  console.log(`${list.length} stations with rain readings; ${ids.length} cities to check`);
  const queue = [];
  for (const id of ids) {
    const c = await readJson(`data/cities/${id}.json`);
    const near = list
      .map((s) => ({ ...s, km: km(c, s) }))
      .filter((s) => s.km <= MAX_KM)
      .sort((a, b) => a.km - b.km)
      .slice(0, 6);
    queue.push({ id, lat: c.lat, near });
  }
  const found = {};
  let done = 0;
  async function worker() {
    for (let q; (q = queue.shift()); ) {
      for (const s of q.near) {
        try {
          const csv = await getText(`${ACCESS}/${s.id}.csv`);
          const strict = csv && stationMonths(csv),
            r = strict || (csv && stationMonths(csv, true));
          if (!r) continue;
          // A station whose year of rain is far from the grid's is likely broken or on the
          // wrong side of a mountain; try the next.
          const grid = data.cities[q.id]?.mm,
            gy = grid ? grid.reduce((a, b) => a + b, 0) : 0,
            sy = r.mm.reduce((a, b) => a + b, 0);
          // Blanks read as dry need a closer match, as missing wet days would also look like this.
          if (gy > 100 && (sy < gy * (strict ? 0.4 : 0.6) || sy > gy * 2.5)) {
            console.log(
              `${q.id}: skip ${s.id} ${s.name}${strict ? '' : ' (blanks as dry)'}, ${sy} mm a year vs grid ${gy}`,
            );
            continue;
          }
          found[q.id] = { ...r, station: s, lat: q.lat };
          break;
        } catch (e) {
          console.warn(`${q.id} ${s.id}: ${e.message}`);
        }
      }
      if (!found[q.id])
        console.log(
          `${q.id}: no station (${q.near.length} within ${MAX_KM} km${q.near[0] ? `, nearest ${q.near[0].id} ${q.near[0].name}` : ''})`,
        );
      if (++done % 25 === 0) console.log(`${done}/${ids.length}`);
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);

  // Calibrate the fallback on every city that has both a station and the grid's counts.
  if (all) {
    const pairs = Object.entries(found)
      .filter(([id]) => steps[id])
      .map(([id, f]) => ({ band: band(f.lat), grid: steps[id], station: f.wet }));
    if (pairs.length) {
      const { gridMm, report } = calibrate(pairs);
      console.log('Mean miss in rain days a month, by line:', JSON.stringify(report));
      data.rain.gridMm = { ...data.rain.gridMm, ...gridMm };
    }
  }
  const gridMm = data.rain.gridMm || {};
  const stations = { ...known };
  for (const id of ids) {
    const w = data.cities[id];
    if (!w) continue;
    const f = found[id];
    if (f) {
      w.wet = f.wet;
      w.mm = f.mm;
      stations[id] = [f.station.id, Math.round(f.station.km)];
    } else {
      stations[id] = null;
      const c = await readJson(`data/cities/${id}.json`),
        i = WET_STEPS.indexOf(gridMm[band(c.lat)]);
      if (steps[id] && i >= 0) w.wet = steps[id][i];
    }
  }
  data.rain = {
    source: 'NOAA GHCN-Daily weather stations',
    url: 'https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily',
    period: `${FIRST}–${LAST}`,
    gridMm,
    stations: Object.fromEntries(
      Object.keys(stations)
        .sort()
        .map((k) => [k, stations[k]]),
    ),
  };
  await writeClimate(data);
  const n = Object.values(data.rain.stations).filter(Boolean).length;
  for (const id of ['tokyo', 'london', 'bangkok', 'lisbon', 'toronto', 'kyoto', 'cairo'])
    if (data.cities[id])
      console.log(
        id,
        JSON.stringify(data.rain.stations[id]),
        'wet',
        data.cities[id].wet.join(','),
        'mm',
        data.cities[id].mm.join(','),
      );
  console.log(`${n} of ${Object.keys(data.cities).length} cities use a station`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
