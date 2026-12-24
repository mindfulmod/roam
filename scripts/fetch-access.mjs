// Step-free access at each place, for wheelchair users and anyone who can't do steps
// (src/access.js). Writes data/access.json places {id: [level, toilet, note?, osm?]}:
//   level 2 = step-free (OSM wheelchair=yes|designated, Wikidata "wheelchair accessible")
//   level 1 = partly (wheelchair=limited, "partially accessible")
//   level 0 = steps, no step-free way in (wheelchair=no, "wheelchair inaccessible")
//   toilet 1 = an accessible toilet on record (toilets:wheelchair=yes), else 0
//   note = wheelchair:description(:en), when short and in English
//   osm = "n123" / "w123" / "r123" the OpenStreetMap object it came from (source link)
// Only places where OpenStreetMap or Wikidata says something are written: no guess for the rest.
// Run by .github/workflows/access.yml (the cloud sandbox cannot reach these hosts). Hand fixes go
// in data/access.json "fix" ({id: [level, toilet, note]} or {id: null} to drop a wrong match).
//
// How a place meets its OpenStreetMap object:
//   1. by Wikidata id (the OSM object carries wikidata=Q…): exact, used whenever it exists;
//   2. else by name within 150 m of the pin (OSM name, name:en or int_name matching the place's
//      name word for word after folding accents and dropping "the", "museum" style words is not
//      done: the whole folded name must be equal, or one must contain the other with 2+ words).
// A match that is some other thing is dropped (wrongThing): the station or bus stop a place is named
// after, or a restaurant that carries a street's or a quarter's name.
// { "recheck": true } in seeds/access/request.json only reads again the objects already on record, by
// id, from the OpenStreetMap API: minutes, not hours, and it drops the wrong things among them.
// When several objects match and disagree, the one with tourism/amenity/historic/leisure wins;
// a remaining tie is "partly".
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'TandemRoads/2.0 (https://github.com/mindfulmod/roam)';
const OUT = path.join(root, 'data/access.json');
const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// City ids from the command line, else seeds/access/request.json "cities" (how the workflow is
// told to retry just the cities a busy server skipped); none = every city.
const request = JSON.parse(
  await readFile(path.join(root, 'seeds/access/request.json'), 'utf8').catch(() => '{}'),
);
const args = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const only = args.length ? args : request.cities || [];

async function overpass(q, tries = 4) {
  for (let i = 1; ; i++) {
    const url = OVERPASS[(i - 1) % OVERPASS.length];
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(q),
      });
      const t = await r.text();
      // A busy server can answer 200 with an XML error page instead of JSON.
      if (r.ok && t.startsWith('{')) return JSON.parse(t);
      const why = (t.match(/<p><strong[^>]*>Error<\/strong>:([^<]+)/) || [])[1] || t.slice(0, 120);
      console.log(`    try ${i}: ${r.status} ${url.split('/')[2]}: ${why.trim()}`);
      if (i >= tries) throw new Error(`${r.status} ${url}`);
    } catch (e) {
      if (i >= tries) throw e;
    }
    await sleep(10000 * i);
  }
}
async function getJson(url, tries = 5) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA } });
      if (r.ok) return await r.json();
      if (i >= tries || (r.status < 500 && r.status !== 429)) throw new Error(`${r.status} ${url}`);
    } catch (e) {
      if (i >= tries) throw e;
    }
    await sleep(20000 * i);
  }
}

const LEVEL = { yes: 2, designated: 2, limited: 1, no: 0 };
const MAIN = ['tourism', 'amenity', 'historic', 'leisure', 'building'];
const fold = (s) =>
  String(s || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\u3040-\u9fff\uac00-\ud7af]+/g, ' ')
    .replace(/\b(the|of|la|le|il|el|de|du|des)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const words = (s) => fold(s).split(' ').filter(Boolean);
function sameName(a, b) {
  const x = fold(a),
    y = fold(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [s, l] = x.length < y.length ? [x, y] : [y, x];
  return words(s).length >= 2 && (' ' + l + ' ').includes(' ' + s + ' ');
}
const osmRef = (e) => e.type[0] + e.id;
function note(t) {
  const d = t['wheelchair:description:en'] || t['wheelchair:description'] || '';
  // English only (the app's language), and short enough for one line.
  if (!d || d.length > 110 || /[^\x20-\x7e\u2019\u2013\u2014]/.test(d)) return '';
  if (
    !/\b(the|a|an|is|are|via|at|on|ramp|lift|elevator|entrance|step|steps|door|access)\b/i.test(d)
  )
    return '';
  return d.replace(/\s+/g, ' ').trim();
}
// Something else that shares the name. A place to eat must be one on the map too, and a sight or a
// shopping street is not the restaurant called after it.
const EATS = /^(restaurant|cafe|bar|pub|fast_food|food_court|ice_cream|biergarten)$/;
const OF_FOOD =
  /^(bakery|pastry|confectionery|deli|cheese|chocolate|tea|coffee|wine|butcher|seafood)$/;
function wrongThing(t, { kind, name }) {
  // Grand Central is a sight in itself.
  if (/station|terminal|gare|bahnhof|estaci|stazione/i.test(name)) return false;
  if (/^(station|halt|subway_entrance|tram_stop|platform|stop)$/.test(t.railway || '')) return true;
  if (t.public_transport || t.highway === 'bus_stop' || t.amenity === 'bus_station') return true;
  const eats = EATS.test(t.amenity || ''),
    food = eats || OF_FOOD.test(t.shop || '') || t.amenity === 'marketplace' || t.craft;
  if (kind === 'eat') return !food;
  return eats && !t.tourism && !t.historic;
}
// One verdict from several OSM objects for the same place.
function pick(els) {
  const tagged = els.filter((e) => e.tags?.wheelchair in LEVEL);
  if (!tagged.length) return null;
  const main = tagged.filter((e) => MAIN.some((k) => e.tags[k]));
  const use = main.length ? main : tagged;
  const levels = [...new Set(use.map((e) => LEVEL[e.tags.wheelchair]))];
  const best = use.find((e) => note(e.tags)) || use[0];
  const level = levels.length === 1 ? levels[0] : 1;
  const toilet = use.some((e) => e.tags['toilets:wheelchair'] === 'yes') ? 1 : 0;
  return [level, toilet, note(best.tags), osmRef(best)];
}

// Wikidata P2846 (wheelchair accessibility): a second source for places OSM leaves blank.
const WD = 'https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=claims&ids=';
// The value items, read by their English label so no Q id is guessed here.
function wdLevel(label) {
  const l = String(label || '').toLowerCase();
  if (/inaccessible|not accessible/.test(l)) return 0;
  if (/partial|limited/.test(l)) return 1;
  if (/accessible/.test(l)) return 2;
  return null;
}
async function wikidata(ids) {
  const raw = {};
  for (let i = 0; i < ids.length; i += 50) {
    const j = await getJson(WD + ids.slice(i, i + 50).join('|'));
    for (const [q, e] of Object.entries(j.entities || {})) {
      const v = (e.claims?.P2846 || []).find((c) => c.rank !== 'deprecated')?.mainsnak?.datavalue
        ?.value?.id;
      if (v) raw[q] = v;
    }
    await sleep(300);
  }
  const vals = [...new Set(Object.values(raw))];
  const level = {};
  for (let i = 0; i < vals.length; i += 50) {
    const j = await getJson(
      'https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=labels&languages=en&ids=' +
        vals.slice(i, i + 50).join('|'),
    );
    for (const [q, e] of Object.entries(j.entities || {})) {
      level[q] = wdLevel(e.labels?.en?.value);
      console.log(`  Wikidata value ${q} "${e.labels?.en?.value}" -> ${level[q]}`);
    }
  }
  const out = {};
  for (const [q, v] of Object.entries(raw)) if (level[v] != null) out[q] = level[v];
  return out;
}

const osm = 'https://api.openstreetmap.org/api/0.6/';
async function recheck(file) {
  const kinds = new Map();
  for (const f of await readdir(path.join(root, 'data/cities')))
    for (const it of JSON.parse(await readFile(path.join(root, 'data/cities', f), 'utf8')).items)
      kinds.set(it.id, it);
  const TYPES = { n: 'nodes', w: 'ways', r: 'relations' },
    tags = new Map();
  for (const [k, type] of Object.entries(TYPES)) {
    const ids = [
      ...new Set(
        Object.values(file.places)
          .map((v) => v[3])
          .filter((s) => s[0] === k && /^\d+$/.test(s.slice(1)))
          .map((s) => s.slice(1)),
      ),
    ];
    for (let i = 0; i < ids.length; i += 40) {
      const j = await getJson(`${osm}${type}.json?${type}=${ids.slice(i, i + 40).join(',')}`);
      for (const e of j.elements) tags.set(k + e.id, e.visible === false ? {} : e.tags || {});
      await sleep(1000);
    }
  }
  for (const [id, v] of Object.entries(file.places)) {
    if (!kinds.has(id)) {
      delete file.places[id];
      continue;
    }
    const t = tags.get(v[3]);
    if (!t) continue; // from Wikidata
    const name = t['name:en'] || t.name || '(no name)',
      what = ['railway', 'amenity', 'shop', 'tourism', 'historic', 'leisure', 'place']
        .filter((k) => t[k])
        .map((k) => `${k}=${t[k]}`)
        .join(' ');
    if (!(t.wheelchair in LEVEL) || wrongThing(t, kinds.get(id))) {
      console.log(
        `drop ${id} (${kinds.get(id)?.kind}): ${v[3]} ${name} ${what} wheelchair=${t.wheelchair}`,
      );
      delete file.places[id];
      continue;
    }
    // Several objects can stand behind one record ("partly"); only a plain change is taken over.
    const level = LEVEL[t.wheelchair];
    if (level !== v[0]) {
      console.log(`${id}: ${v[0]} on record, ${level} now (${v[3]} ${name})`);
      if (v[0] !== 1) v[0] = level;
    }
    if (t['toilets:wheelchair'] === 'yes') v[1] = 1;
    v[2] = note(t);
  }
  file.checked = new Date().toISOString().slice(0, 10);
  await writeFile(OUT, JSON.stringify(file, null, 1) + '\n');
}

const old = JSON.parse(await readFile(OUT, 'utf8').catch(() => '{}'));
if (request.recheck && !args.length) {
  await recheck(old);
  process.exit();
}
const places = [];
for (const f of (await readdir(path.join(root, 'data/cities'))).sort()) {
  const c = JSON.parse(await readFile(path.join(root, 'data/cities', f), 'utf8'));
  if (only.length && !only.includes(c.id)) continue;
  for (const it of c.items || [])
    if (Number.isFinite(it.lat) && Number.isFinite(it.lon))
      places.push({
        id: it.id,
        kind: it.kind,
        city: c.id,
        name: it.name,
        local: it.local?.name || it.local || '',
        lat: it.lat,
        lon: it.lon,
        q: it.wikidata,
        approx: !!it.pinApproximate,
      });
}
const found = {};
const how = { wikidata: 0, name: 0, wd: 0 };

// Written every 50 cities too, so a run the servers cut short still keeps what it found.
async function save() {
  const keep = only.length
    ? Object.fromEntries(
        Object.entries(old.places || {}).filter(([id]) => !places.some((p) => p.id === id)),
      )
    : {};
  const out = {
    source:
      'OpenStreetMap wheelchair tags (© OpenStreetMap contributors, ODbL); else Wikidata P2846',
    url: 'https://wiki.openstreetmap.org/wiki/Key:wheelchair',
    checked: new Date().toISOString().slice(0, 10),
    fixNote: old.fixNote || 'Hand fixes win: [level, toilet, note] or null to drop a wrong match.',
    fix: old.fix || {},
    places: Object.fromEntries(
      Object.entries({ ...keep, ...found })
        .map(([id, v]) => [id, v[2] ? v : [v[0], v[1], '', v[3]]])
        .sort(([a], [b]) => (a < b ? -1 : 1)),
    ),
  };
  await writeFile(OUT, JSON.stringify(out, null, 1) + '\n');
}

// 1 and 2: every object with a wheelchair tag within 200 m of each pin, one query per city;
// a place takes the objects that carry its Wikidata id, else the ones with its name.
const cities = [...new Set(places.map((p) => p.city))];
for (const [n, city] of cities.entries()) {
  const ps = places.filter((p) => p.city === city);
  const q =
    '[out:json][timeout:90];(' +
    ps
      .map((p) => {
        // A box about 200 m each way: box filters are the cheapest thing to ask Overpass.
        const d = 0.002,
          e = d / Math.max(0.2, Math.cos((p.lat * Math.PI) / 180));
        const b = [p.lat - d, p.lon - e, p.lat + d, p.lon + e].map((x) => x.toFixed(5));
        return `nwr["wheelchair"](${b.join(',')});`;
      })
      .join('') +
    ');out tags center;';
  let j;
  try {
    j = await overpass(q);
  } catch (e) {
    console.warn(`  ${city}: ${e.message}`);
    continue;
  }
  const els = j.elements || [];
  for (const p of ps) {
    const byQ = p.q ? els.filter((e) => e.tags?.wikidata === p.q && !wrongThing(e.tags, p)) : [];
    let v = byQ.length && pick(byQ);
    if (v) {
      ((found[p.id] = v), how.wikidata++);
      continue;
    }
    if (p.approx) continue;
    const near = els.filter((e) => {
      const at = e.center || e;
      if (!Number.isFinite(at.lat)) return false;
      // Near this pin (a big park's middle can sit a little way off), not another place's.
      const km =
        Math.hypot(at.lat - p.lat, (at.lon - p.lon) * Math.cos((p.lat * Math.PI) / 180)) * 111;
      if (km > 0.6) return false;
      const t = e.tags || {};
      if (wrongThing(t, p)) return false;
      if (t.wikidata && p.q && t.wikidata !== p.q) return false;
      return [t.name, t['name:en'], t.int_name, t.alt_name].some(
        (x) => x && (sameName(x, p.name) || (p.local && sameName(x, p.local))),
      );
    });
    v = near.length && pick(near);
    if (v) ((found[p.id] = v), how.name++);
  }
  if (n % 25 === 0)
    console.log(`OSM ${n + 1}/${cities.length} cities, ${Object.keys(found).length} found`);
  if (n % 50 === 49) await save();
  await sleep(2000);
}
const withQ = places.filter((p) => p.q);

// 3. Wikidata's own statement, where OSM said nothing.
try {
  const wd = await wikidata([...new Set(withQ.filter((p) => !found[p.id]).map((p) => p.q))]);
  for (const p of withQ)
    if (!found[p.id] && p.q in wd) ((found[p.id] = [wd[p.q], 0, '', 'wd:' + p.q]), how.wd++);
} catch (e) {
  console.warn(`Wikidata lookup stopped (${e.message})`);
}

await save();
const lv = [0, 0, 0];
for (const v of Object.values(found)) lv[v[0]]++;
console.log(
  `${Object.keys(found).length} of ${places.length} places: step-free ${lv[2]}, partly ${lv[1]}, steps ${lv[0]}`,
);
console.log(`  by Wikidata id ${how.wikidata}, by name ${how.name}, Wikidata only ${how.wd}`);
