// Driving times from each home city (costs.json origins) to the guide's cities near it, for the
// weekend trips page (src/weekend.js). Writes data/weekend.json "drives". Run by
// .github/workflows/drives.yml (the cloud sandbox cannot reach the router).
//
//   node scripts/fetch-drives.mjs             # every home city
//   node scripts/fetch-drives.mjs toronto     # only these
//
// Source: OSRM on OpenStreetMap roads (ODbL), the FOSSGIS server at routing.openstreetmap.de.
// These are free-flow times with no stops and no queues, so the app rounds them up and says "about".
// Each is [minutes, km] and, where the way goes by ferry, [minutes, km, 1].
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'TandemRoads/2.0 (https://github.com/mindfulmod/roam)';
const HOST = 'https://routing.openstreetmap.de/routed-car';
const NEAR_KM = 650, // as the crow flies: further than this is no weekend drive
  MAX_MIN = 420;
const OUT = 'data/weekend.json';
// Home cities with no page of their own: the middle of town. The origins' own points are airports.
const CENTRE = {
  winnipeg: [49.895, -97.138],
  calgary: [51.045, -114.063],
  edmonton: [53.544, -113.49],
  washington: [38.9, -77.036],
  atlanta: [33.755, -84.39],
  dallas: [32.78, -96.8],
  houston: [29.76, -95.367],
  phoenix: [33.448, -112.074],
  delhi: [28.632, 77.22],
  lagos: [6.455, 3.394],
};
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
    await sleep(4000 * i);
  }
}
function hav(a, b) {
  const r = Math.PI / 180,
    x =
      Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
      Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}

const only = process.argv.slice(2),
  { origins } = await readJson('data/costs.json'),
  cities = await Promise.all(
    (await readdir(path.join(root, 'data/cities'))).map((f) => readJson('data/cities/' + f)),
  ),
  out = await readJson(OUT).catch(() => ({}));
out.drives ||= {};
for (const o of origins) {
  if (only.length && !only.includes(o.id)) continue;
  const own = cities.find((c) => c.id === o.id),
    at = own || (CENTRE[o.id] && { lat: CENTRE[o.id][0], lon: CENTRE[o.id][1] });
  if (!at) throw new Error(`No middle of town for ${o.id}: add it to CENTRE`);
  const near = cities
      .filter((c) => c.id !== o.id && hav(at, c) > 25 && hav(at, c) < NEAR_KM)
      .sort((a, b) => hav(at, a) - hav(at, b)),
    row = {};
  for (const c of near) {
    const j = await getJson(
      `${HOST}/route/v1/driving/${at.lon},${at.lat};${c.lon},${c.lat}?overview=false&steps=true`,
    ).catch((e) => (console.log(`${o.id} > ${c.id}: ${e.message}`), null));
    await sleep(1100);
    const r = j?.routes?.[0];
    if (!r) continue;
    // A pin far from any road (an island with no car ferry) is moved to the nearest one.
    if (j.waypoints.some((w) => w.distance > 8000)) {
      console.log(`${o.id} > ${c.id}: no road within 8 km`);
      continue;
    }
    const min = Math.round(r.duration / 60);
    if (min > MAX_MIN) continue;
    const ferry = r.legs.some((l) => l.steps.some((s) => s.mode === 'ferry'));
    row[c.id] = [min, Math.round(r.distance / 1000), ...(ferry ? [1] : [])];
  }
  out.drives[o.id] = row;
  console.log(o.id, JSON.stringify(row));
}
out.drivesChecked = new Date().toISOString().slice(0, 10);
await writeFile(path.join(root, OUT), JSON.stringify(out, null, 1) + '\n');
