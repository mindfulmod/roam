// Guide data checks. These run without a browser and catch the mistakes that are easy to make
// when a city file is edited by hand or by a script.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile, readdir } from 'node:fs/promises';
import { root } from './helpers.mjs';

const json = async (p) => JSON.parse(await readFile(path.join(root, p), 'utf8'));
const meta = await json('data/meta.json');
const files = (await readdir(path.join(root, 'data/cities'))).filter((f) => f.endsWith('.json'));
const cities = await Promise.all(files.map((f) => json('data/cities/' + f)));

test('every city file is listed once in meta.cityOrder, and nothing else is', () => {
  assert.deepEqual([...meta.cityOrder].sort(), files.map((f) => f.slice(0, -5)).sort());
  assert.equal(new Set(meta.cityOrder).size, meta.cityOrder.length);
});

test('city ids match their file names and are safe to use in links', () => {
  for (const [i, c] of cities.entries()) {
    assert.equal(c.id + '.json', files[i]);
    assert.match(c.id, /^[a-z0-9-]+$/);
  }
});

test('cities have a name, a country and coordinates on the globe', () => {
  for (const c of cities) {
    assert.ok(c.name && c.country, c.id);
    assert.ok(Math.abs(c.lat) <= 90 && Math.abs(c.lon) <= 180, c.id);
    assert.ok(Array.isArray(c.items) && c.items.length > 0, c.id + ' has no places');
  }
});

test('place ids are unique across the whole guide and safe to use in links', () => {
  const seen = new Map();
  for (const c of cities)
    for (const p of c.items) {
      assert.match(String(p.id), /^[a-z0-9-]+$/, `${c.id}: ${p.id}`);
      assert.ok(!seen.has(p.id), `${p.id} is in both ${seen.get(p.id)} and ${c.id}`);
      seen.set(p.id, c.id);
    }
});

test('places have a name, a kind and coordinates near their city', () => {
  const km = (a, b) => {
    const r = Math.PI / 180,
      x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r),
      y = (b.lat - a.lat) * r;
    return Math.hypot(x, y) * 6371;
  };
  for (const c of cities)
    for (const p of c.items) {
      assert.ok(p.name && p.kind, `${c.id}: ${p.id}`);
      assert.ok(Number.isFinite(p.lat) && Number.isFinite(p.lon), `${p.id} has no coordinates`);
      // Day trips can be far out; this only catches swapped or mistyped coordinates.
      assert.ok(km(c, p) < 600, `${p.id} is ${Math.round(km(c, p))} km from ${c.id}`);
    }
});

test('links in the guide data are http(s) only', async () => {
  const bad = [];
  const walk = (v, where) => {
    if (typeof v === 'string') {
      if (/^\s*(javascript|data|vbscript):/i.test(v)) bad.push(where);
    } else if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) walk(x, where + '.' + k);
  };
  for (const c of cities) walk(c, c.id);
  for (const f of ['shopping.json', 'stories.json', 'costs.json']) walk(await json('data/' + f), f);
  assert.deepEqual(bad, []);
});

// Drawn skylines (src/skyline.js, data/skylines.json): every city has a recipe, every recipe
// names only marks, land and building styles the drawing code knows, and each one draws.
test('every city has a drawn skyline that draws', async () => {
  const vm = await import('node:vm');
  const ctx = { esc: (s) => String(s) };
  vm.createContext(ctx);
  vm.runInContext(
    (await readFile(path.join(root, 'src/seasons.js'), 'utf8')) +
      (await readFile(path.join(root, 'src/skyline.js'), 'utf8')) +
      ';globalThis.out={SKY_MARKS,SKY_STYLE,skylineSvg,citySeason,SE_BLOOM};',
    ctx,
  );
  const { SKY_MARKS, SKY_STYLE, skylineSvg, citySeason, SE_BLOOM } = ctx.out;
  const sky = await json('data/skylines.json'),
    landmarks = await json('data/landmarks.json'),
    used = new Set();
  const lands = ['alps', 'hills', 'cone', 'mesa', 'dunes', 'loaf', 'karst', 'cliff', 'horn'];
  assert.deepEqual(Object.keys(sky).sort(), [...meta.cityOrder].sort());
  for (const [id, s] of Object.entries(sky)) {
    if (s.b) assert.ok(SKY_STYLE[s.b], `${id}: building style ${s.b}`);
    for (const l of s.l || []) assert.ok(lands.includes(l[0]), `${id}: land ${l[0]}`);
    for (const m of s.m || []) {
      assert.ok(SKY_MARKS[m[0]] || landmarks[m[0]], `${id}: mark ${m[0]}`);
      if (landmarks[m[0]]) used.add(m[0]);
      assert.ok(m[1] >= 0.05 && m[1] <= 0.95, `${id}: ${m[0]} sits off the strip`);
    }
    const svg = skylineSvg(id, { ...s, d: landmarks }, id);
    assert.ok(!/NaN|undefined/.test(svg), `${id} draws bad numbers`);
  }
  // A landmark nobody uses is a typo or a leftover; one that shares a shared mark's name hides it.
  for (const k of Object.keys(landmarks)) {
    assert.ok(used.has(k), `landmark ${k} is not on any skyline`);
    assert.ok(!SKY_MARKS[k], `landmark ${k} has the same name as a shared mark`);
  }

  // The months (src/seasons.js): every city draws in all twelve, and they are true to the place.
  const seasons = await json('data/seasons.json'),
    climate = (await json('data/climate.json')).cities,
    height = await json('data/height.json'),
    at = (id, m) => citySeason(town(id), m);
  function town(id) {
    const c = cities.find((x) => x.id === id);
    const se = {
      peak: seasons.peaks[id],
      bloom: seasons.bloom[id],
      autumn: seasons.autumn[id],
      bare: seasons.noTrees.includes(id),
      mild: seasons.noSnow.includes(id),
      cool: seasons.noHeat.includes(id),
    };
    return {
      ...c,
      climate: climate[id],
      height: height.fix.cities[id] ?? height.cities[id],
      skyline: { ...sky[id], d: landmarks, se },
    };
  }
  for (const k of ['peaks', 'bloom', 'autumn'])
    for (const id of Object.keys(seasons[k])) assert.ok(sky[id], `seasons ${k}: no city ${id}`);
  for (const id of [...seasons.noTrees, ...seasons.noSnow, ...seasons.noHeat])
    assert.ok(sky[id], `seasons: no city ${id}`);
  for (const [id, list] of Object.entries(seasons.bloom))
    for (const [kind, months] of list) {
      assert.ok(SE_BLOOM[kind], `${id}: bloom ${kind}`);
      assert.ok(months.length && months.every((m) => m >= 1 && m <= 12), `${id}: bloom months`);
    }
  for (const id of Object.keys(sky)) {
    const c = town(id);
    for (let m = 1; m <= 12; m++) {
      const se = citySeason(c, m);
      assert.ok(se, `${id}: no season for month ${m}`);
      assert.ok(
        !/NaN|undefined/.test(skylineSvg(id, c.skyline, id, se)),
        `${id} in month ${m} draws bad numbers`,
      );
      // No snow in the streets of the tropics or of anywhere mild.
      if (se.snow) assert.ok(Math.abs(c.lat) > 30 && climate[id].lo[m - 1] <= 1, `${id} snow ${m}`);
    }
  }
  const words = (id) => Array.from({ length: 12 }, (_, i) => at(id, i + 1).word);
  assert.equal(at('kyoto', 4).tree, 'pink');
  assert.equal(at('kyoto', 11).tree, 'gold');
  assert.equal(at('montreal', 1).snow, 2);
  assert.equal(at('montreal', 7).snow, 0);
  assert.equal(at('queenstown', 4).tree, 'gold', 'autumn is in April south of the equator');
  assert.equal(at('queenstown', 10).tree, 'fresh');
  assert.equal(at('tromso', 6).word, 'Midnight sun');
  assert.equal(at('tromso', 12).word, 'Polar night');
  assert.equal(at('delhi', 5).word, 'Dry heat');
  assert.equal(at('mumbai', 7).falls, 'rain');
  assert.equal(at('mumbai', 1).falls, '');
  assert.ok(!words('singapore').some((w) => /snow|leaves/i.test(w)));
  // Fuji is white in January and bare in August.
  assert.ok(at('fuji-five-lakes', 1).cap > 0.6);
  assert.equal(at('fuji-five-lakes', 8).cap, 0);
});

// The traveller's quick guide (data/guide.json): every city has its own notes and its country's.
test('every city has quick-guide notes of its own and for its country', async () => {
  const guide = await json('data/guide.json');
  for (const c of cities) {
    const k = guide.countries[c.country];
    assert.ok(k, c.country);
    for (const f of ['english', 'water', 'pay', 'tip', 'plugs', 'drive', 'watch', 'sources'])
      assert.ok(k[f], `${c.country} is missing ${f}`);
    const g = guide.cities[c.id];
    assert.ok(g?.transit && g?.watch, c.id + ' needs getting-around and pickpocket notes');
  }
});
