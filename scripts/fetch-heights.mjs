// Ground height of every city and place pin, for the "Up high" card (src/high.js).
// Writes data/height.json: cities {id: metres} for every city, places {id: metres} only for
// places at 2,000 m or more. Run by .github/workflows/heights.yml (the cloud sandbox cannot reach
// the host). Hand fixes go in data/height.json "fix" (cities or places): they win over the lookup,
// for a pin that sits on a peak or a park while people stay lower down.
//
//   node scripts/fetch-heights.mjs          # every city and place again
//
// Source: Open-Meteo elevation API (Copernicus DEM GLO-90, 90 m terrain), free, no key.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'TandemRoads/2.0 (https://github.com/mindfulmod/roam)';
const OUT = path.join(root, 'data/height.json');
const PLACE_MIN = 2000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url, tries = 6) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA } });
      if (r.ok) return await r.json();
      if (i >= tries || (r.status < 500 && r.status !== 429)) throw new Error(`${r.status} ${url}`);
    } catch (e) {
      if (i >= tries) throw e;
    }
    await sleep(30000 * i);
  }
}
async function elevations(points) {
  const out = [];
  for (let i = 0; i < points.length; i += 100) {
    const part = points.slice(i, i + 100),
      q = (k) => part.map((p) => p[k].toFixed(4)).join(',');
    const j = await getJson(
      `https://api.open-meteo.com/v1/elevation?latitude=${q('lat')}&longitude=${q('lon')}`,
    );
    out.push(...j.elevation);
    // Open-Meteo counts each point as a call (600 a minute): one batch every 12 s.
    await sleep(12000);
  }
  return out.map((m) => Math.max(0, Math.round(m)));
}

const old = JSON.parse(await readFile(OUT, 'utf8').catch(() => '{}'));
const cities = [],
  places = [];
for (const f of (await readdir(path.join(root, 'data/cities'))).sort()) {
  const c = JSON.parse(await readFile(path.join(root, 'data/cities', f), 'utf8'));
  cities.push({ id: c.id, lat: c.lat, lon: c.lon });
  for (const it of c.items || [])
    if (Number.isFinite(it.lat) && Number.isFinite(it.lon))
      places.push({ id: it.id, lat: it.lat, lon: it.lon });
}
const ce = await elevations(cities),
  pe = await elevations(places);
const out = {
  source: 'Open-Meteo elevation API (Copernicus DEM GLO-90)',
  url: 'https://open-meteo.com/en/docs/elevation-api',
  fix: old.fix || { cities: {}, places: {} },
  cities: Object.fromEntries(cities.map((c, i) => [c.id, ce[i]])),
  places: Object.fromEntries(
    places.map((p, i) => [p.id, pe[i]]).filter(([, m]) => m >= PLACE_MIN),
  ),
};
await writeFile(OUT, JSON.stringify(out, null, 2) + '\n');
console.log(
  `${cities.length} cities, ${Object.keys(out.places).length} places at ${PLACE_MIN} m or more`,
);
for (const [id, m] of Object.entries(out.cities).filter(([, m]) => m >= 1500))
  console.log(`  ${id} ${m}`);
