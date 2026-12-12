// Ground height of every city and place pin, for the "Up high" card (src/high.js).
// Writes data/height.json: cities {id: metres} for every city, places {id: metres} only for
// places at 2,000 m or more. Run by .github/workflows/heights.yml (the cloud sandbox cannot reach
// the host). Hand fixes go in data/height.json "fix" (cities or places): they win over the lookup,
// for a pin that sits on a peak or a park while people stay lower down.
//
//   node scripts/fetch-heights.mjs          # every city and place again
//
// Sources: Wikidata's elevation (P2044) for the city or place first; where it has none, the
// ground at the pin from Open-Meteo's elevation API (Copernicus DEM GLO-90, 90 m terrain). Open-
// Meteo allows 5,000 points an hour, so places only get a terrain lookup when they could be high:
// in a city at 1,000 m or more, or far out of town (a day trip up a mountain).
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

const WD = 'https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=claims&ids=';
const FOOT = 'http://www.wikidata.org/entity/Q3710';
// Wikidata elevations in metres, by Q id.
async function wikidata(ids) {
  const out = {};
  for (let i = 0; i < ids.length; i += 50) {
    const j = await getJson(WD + ids.slice(i, i + 50).join('|'));
    for (const [q, e] of Object.entries(j.entities || {})) {
      const v = (e.claims?.P2044 || []).find((c) => c.rank !== 'deprecated')?.mainsnak?.datavalue
        ?.value;
      if (!v) continue;
      const n = Number(v.amount) * (v.unit === FOOT ? 0.3048 : 1);
      if (Number.isFinite(n) && n > -500 && n < 9000) out[q] = Math.round(n);
    }
    await sleep(300);
  }
  return out;
}
const hav = (a, b) => {
  const r = Math.PI / 180,
    x =
      Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
      Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};

const old = JSON.parse(await readFile(OUT, 'utf8').catch(() => '{}'));
const cities = [],
  places = [];
for (const f of (await readdir(path.join(root, 'data/cities'))).sort()) {
  const c = JSON.parse(await readFile(path.join(root, 'data/cities', f), 'utf8'));
  cities.push({ id: c.id, lat: c.lat, lon: c.lon, q: c.wikidata });
  for (const it of c.items || [])
    if (Number.isFinite(it.lat) && Number.isFinite(it.lon))
      places.push({ id: it.id, lat: it.lat, lon: it.lon, q: it.wikidata, city: c });
}
const wd = await wikidata([...new Set([...cities, ...places].map((x) => x.q).filter(Boolean))]);
console.log(`Wikidata: ${Object.keys(wd).length} heights`);
let terrain = [];
try {
  terrain = await elevations(cities);
} catch (e) {
  console.warn(`Terrain lookup for cities failed (${e.message})`);
}
const cityM = {};
cities.forEach((c, i) => {
  const w = wd[c.q],
    t = terrain[i];
  if (Number.isFinite(w) && Number.isFinite(t) && Math.abs(w - t) > 600)
    console.log(`  check ${c.id}: Wikidata ${w}, terrain ${t}`);
  const m = Number.isFinite(w) ? w : t;
  if (Number.isFinite(m)) cityM[c.id] = Math.max(0, m);
});
const placeM = {};
for (const p of places) if (Number.isFinite(wd[p.q])) placeM[p.id] = wd[p.q];
const ask = places.filter(
  (p) => !(p.id in placeM) && ((cityM[p.city.id] ?? 0) >= 1000 || hav(p, p.city) > 8),
);
console.log(`Terrain lookup for ${ask.length} places`);
try {
  const t = await elevations(ask);
  ask.forEach((p, i) => (placeM[p.id] = t[i]));
} catch (e) {
  console.warn(`Terrain lookup for places stopped (${e.message}); kept what came back`);
}
const out = {
  source: 'Wikidata elevation (P2044); else Open-Meteo elevation API (Copernicus DEM GLO-90)',
  url: 'https://open-meteo.com/en/docs/elevation-api',
  sources: old.sources || [],
  fixNote: old.fixNote,
  fix: old.fix || { cities: {}, places: {} },
  lower: old.lower || {},
  cities: cityM,
  places: Object.fromEntries(
    Object.entries(placeM)
      .filter(([, m]) => m >= PLACE_MIN)
      .sort(),
  ),
};
await writeFile(OUT, JSON.stringify(out, null, 2) + '\n');
console.log(
  `${Object.keys(cityM).length} of ${cities.length} cities, ${Object.keys(out.places).length} places at ${PLACE_MIN} m or more`,
);
for (const [id, m] of Object.entries(cityM).filter(([, m]) => m >= 1500))
  console.log(`  ${id} ${m}`);
for (const [id, m] of Object.entries(out.places)) console.log(`  place ${id} ${m}`);
