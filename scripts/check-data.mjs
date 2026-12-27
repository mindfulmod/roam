// Checks every city file before a build: the fields the app reads, ids, pins, costs and seasons.
//   node scripts/check-data.mjs
// Errors fail the run (and the pull request check); warnings are printed only.
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REGIONS, TYPES } from './add-city.mjs';
import { costModel } from './day-costs.mjs';
import { dishSlug } from './dish-slug.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = async (p) => JSON.parse(await readFile(path.join(root, p), 'utf8'));
const km = (a, b) => {
  const r = Math.PI / 180,
    h =
      Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
      Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

const meta = await readJson('data/meta.json');
const costs = await readJson('data/costs.json');
const photos = await readJson('data/photos.json');
const errors = [],
  warnings = [];
const err = (m) => errors.push(m),
  warn = (m) => warnings.push(m);
// A stock placeholder alt ("a photo of a monument in Peru, identified by ID") reads out as nonsense.
for (const [id, ph] of Object.entries(photos))
  if (/identified by ID|^This is a photo of/i.test(ph?.alt || ''))
    err(`${id}: photo alt is a placeholder; name the place`);

// Weekly rates (data/fx.json): each one positive, known, and within 2x of the fixed rate, so a
// bad feed can't slip through; an old date is a warning (the refresh workflow has stopped).
const fx = await readJson('data/fx.json');
if (fx.asOf) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fx.asOf)) err(`fx.json: bad asOf ${fx.asOf}`);
  else if (Date.now() - Date.parse(fx.asOf) > 30 * 864e5)
    warn(`fx.json: rates are from ${fx.asOf}; is the Refresh exchange rates workflow running?`);
  for (const [k, v] of Object.entries(fx.rates || {})) {
    if (!costs.fx[k]) err(`fx.json: ${k} is not a currency in costs.json`);
    else if (!(v > 0) || v / costs.fx[k] > 2 || costs.fx[k] / v > 2)
      err(`fx.json: ${k} ${v} is far from the fixed ${costs.fx[k]}`);
    if (!fx.from?.[k]) err(`fx.json: ${k} has no source`);
  }
}
// A currency the weekly refresh leaves out (no source, or held for a big jump) keeps its fixed rate:
// the boliviano stayed 70% too dear for weeks that way. Someone has to look and date it.
for (const { country } of costs.origins)
  if (!(costs.drive.fuel[country] > 0)) err(`costs.json drive.fuel: no pump price for ${country}`);
for (const k of Object.keys(costs.fx)) {
  if (k === 'USD' || fx.rates?.[k]) continue;
  const hand = costs.fxHand?.[k];
  if (!hand?.asOf || !/^https:/.test(hand.url || ''))
    err(`${k}: no fresh rate; look it up, then set costs.json fx and fxHand (asOf, why, url)`);
  else if (Date.now() - Date.parse(hand.asOf) > 90 * 864e5)
    warn(`${k}: rate set by hand on ${hand.asOf}; look it up again`);
}

const onDisk = (await readdir(path.join(root, 'data/cities'))).map((f) => f.replace('.json', ''));
for (const id of onDisk)
  if (!meta.cityOrder.includes(id)) err(`${id}: file exists but is not in meta.cityOrder`);
if (new Set(meta.cityOrder).size !== meta.cityOrder.length) err('meta.cityOrder has duplicates');

const CITY_KEYS = [
  'id',
  'name',
  'country',
  'region',
  'lat',
  'lon',
  'wiki',
  'tagline',
  'summary',
  'days',
  'bestMonths',
  'seasonNote',
  'arrival',
  'gettingAround',
  'cashTip',
  'dailyBudget',
  'currency',
  'cashPerDay',
  'foodTip',
  'buyTip',
  'baseArea',
  'connections',
  'sources',
  'reviewSource',
  'items',
];
const ITEM_KEYS = [
  'id',
  'name',
  'kind',
  'lat',
  'lon',
  'wiki',
  'summary',
  'expect',
  'tip',
  'area',
  'duration',
  'price',
  'priceNote',
  'bestTime',
  'reservation',
  'priority',
  'sourceUrls',
  'experienceTypes',
  'whyVisit',
  'visitFlow',
  'bestFor',
  'tradeoffs',
];
const seen = new Set(),
  qids = new Map();
// Identity fields from scripts/refresh-identity.mjs.
function checkIdentity(p) {
  if (p.wikidata !== undefined && !/^Q\d{1,12}$/.test(p.wikidata))
    err(`${p.id}: bad wikidata id ${p.wikidata}`);
  if (
    p.local !== undefined &&
    !(
      typeof p.local?.name === 'string' &&
      p.local.name.trim() &&
      p.local.name.length <= 80 &&
      /^[a-z]{2,3}(-[a-z]{2,4})?$/.test(p.local.lang || '')
    )
  )
    err(`${p.id}: local must be { name, lang }`);
}
// A list of month numbers, 1 to 12, in order.
const months = (m) =>
  Array.isArray(m) &&
  m.length > 0 &&
  m.every((x, i) => Number.isInteger(x) && x >= 1 && x <= 12 && (!i || x > m[i - 1]));
const festOld = []; // festivals whose last known dates have passed
let places = 0,
  noCover = 0;
for (const id of meta.cityOrder) {
  if (!existsSync(path.join(root, `data/cities/${id}.json`))) {
    err(`${id}: in meta.cityOrder but has no file`);
    continue;
  }
  const c = await readJson(`data/cities/${id}.json`);
  if (c.id !== id) err(`${id}: file name and id differ`);
  for (const k of CITY_KEYS) if (c[k] === undefined || c[k] === null) err(`${id}: missing ${k}`);
  checkIdentity(c);
  for (const e of c.events || [])
    if (
      !e.name ||
      !e.when ||
      !e.note ||
      !months(e.months) ||
      (e.url !== undefined && !/^https:\/\//.test(e.url))
    )
      err(`${id}: event needs name, when, note, months 1-12 and an https url if any`);
    else {
      // The days it is on, for the day plan and Today (src/holidays.js): the same every year
      // (MM-DD), or announced for one year (YYYY-MM-DD).
      const day = (d) => !Number.isNaN(Date.parse(d.length === 5 ? `2028-${d}` : d));
      for (const o of e.on || [])
        if (
          !/^(\d{4}-)?\d\d-\d\d$/.test(o.from) ||
          !/^(\d{4}-)?\d\d-\d\d$/.test(o.to) ||
          o.from.length !== o.to.length ||
          !day(o.from) ||
          !day(o.to) ||
          o.from > o.to ||
          !e.months.includes(Number(o.from.slice(-5, -3))) ||
          !o.what ||
          o.what.length > 30 ||
          !o.sub ||
          o.sub.length > 50 ||
          !o.start !== !o.end ||
          (o.start && !(/^\d\d:\d\d$/.test(o.start) && o.start < o.end && o.end <= '24:00'))
        )
          err(
            `${id}: ${e.name}: "on" needs from and to (MM-DD or YYYY-MM-DD), what (30 letters), sub (50), and both start and end if any`,
          );
      if (e.usual && !(e.usual.length === 2 && e.usual.every(day) && e.usual[0] < e.usual[1]))
        err(`${id}: ${e.name}: "usual" needs the first and last day it can fall on (MM-DD)`);
      // A festival that moves needs its new dates looked up (docs/next-up.md, Festivals).
      const last = (e.on || [])
        .map((o) => o.to)
        .sort()
        .at(-1);
      if (last?.length > 5 && last < new Date().toISOString().slice(0, 10))
        festOld.push(`${id}: ${e.name}`);
    }
  if (!REGIONS.includes(c.region)) err(`${id}: unknown region ${c.region}`);
  if (!costs.fx[c.currency]) err(`${id}: no exchange rate for ${c.currency}`);
  if (!costs.cities[id]?.hotel) err(`${id}: no hotel estimate in costs.json`);
  // Getting there past the big airport (docs/prices.md): a round trip for one person, in US$.
  const { hop, land, via, air, rough } = costs.cities[id] || {},
    more = hop || land;
  if (hop && land) err(`${id}: hop and land are the same stretch; keep one`);
  if (more && !(more[0] >= 10 && more[1] > more[0] && more[1] <= 1000))
    err(`${id}: ${hop ? 'hop' : 'land'} [${more}] must be US$ there and back, low then high`);
  if (more && !via) err(`${id}: say how you get there (via) beside its hop or land`);
  if (air && !hop) err(`${id}: air needs the hop it always costs`);
  if (rough && !land) err(`${id}: rough needs the land price it always costs`);
  if (!/^[LSHP]{12}$/.test(costs.seasons[id] || '')) err(`${id}: no seasons in costs.json`);
  if (!(Math.abs(c.lat) <= 90 && Math.abs(c.lon) <= 180)) err(`${id}: bad coordinates`);
  for (const x of c.connections || [])
    if (!meta.cityOrder.includes(x.to)) err(`${id}: connection to unknown city ${x.to}`);
  if (!photos[id]) noCover++;
  else if (!/^https?:/.test(photos[id].data) && !existsSync(path.join(root, photos[id].data)))
    err(`${id}: cover file ${photos[id].data} is missing`);
  for (const p of c.items || []) {
    if (p.mustOrder && !Array.isArray(p.mustOrder)) err(`${p.id}: mustOrder must be a list`);
    places++;
    if (seen.has(p.id)) err(`${p.id}: duplicate place id`);
    seen.add(p.id);
    if (meta.cityOrder.includes(p.id)) err(`${p.id}: place id clashes with a city id`);
    for (const k of ITEM_KEYS)
      if (p[k] === undefined || p[k] === null) err(`${p.id}: missing ${k}`);
    if (!['see', 'eat', 'shop'].includes(p.kind)) err(`${p.id}: kind ${p.kind}`);
    for (const x of p.seasonal || [])
      if (!x.tip || !months(x.months)) err(`${p.id}: seasonal needs a tip and months 1-12`);
    if (!Array.isArray(p.price) || p.price.length !== 2) err(`${p.id}: price must be [low, high]`);
    for (const t of p.experienceTypes || []) if (!TYPES[t]) err(`${p.id}: unknown type ${t}`);
    if (typeof p.lat !== 'number' || typeof p.lon !== 'number') err(`${p.id}: bad pin`);
    else {
      const d = km(c, p);
      if (d > 450) err(`${p.id}: pin is ${Math.round(d)} km from ${c.name}`);
      else if (d > 60 && !p.excursion && p.duration < 6)
        warn(`${p.id}: ${Math.round(d)} km from the city but not marked as an excursion`);
    }
    checkIdentity(p);
    if (p.wikidata) {
      if (qids.has(p.wikidata)) warn(`${p.id}: same Wikidata item as ${qids.get(p.wikidata)}`);
      else qids.set(p.wikidata, p.id);
    }
    const read = p.signals?.wikipedia?.title;
    if (read && ((read === c.wiki && !p.ownsCityArticle) || p.noReadership))
      err(`${p.id}: ranked on ${read}, which is not an article about this place`);
    if (read && c.items.some((x) => x !== p && x.signals?.wikipedia?.title === read))
      warn(`${p.id}: shares Wikipedia readers (${read}) with another place`);
    const ph = photos[p.id];
    // AM's rule: no place without a real photo (hand-photos.mjs finds one; a labelled
    // stand-in is fine).
    if (!ph) err(`${p.id}: no photo (pick one with scripts/hand-photos.mjs)`);
    if (ph && !/^https?:/.test(ph.data) && !existsSync(path.join(root, ph.data)))
      err(`${p.id}: photo file ${ph.data} is missing`);
  }
}
// The traveller's quick guide (data/guide.json, src/guide.js).
{
  const guide = await readJson('data/guide.json'),
    countryOf = {};
  for (const id of meta.cityOrder)
    countryOf[id] = (await readJson(`data/cities/${id}.json`)).country;
  const used = new Set(Object.values(countryOf));
  const scale = (where, v, max) =>
    (Array.isArray(v) &&
      Number.isInteger(v[0]) &&
      v[0] >= 1 &&
      v[0] <= max &&
      typeof v[1] === 'string') ||
    err(`guide ${where}: needs [1-${max}, "note"]`);
  const srcs = (where, s) =>
    (s || []).forEach(
      (x) =>
        (x.title && /^https:\/\//.test(x.url)) ||
        err(`guide ${where}: bad source ${JSON.stringify(x)}`),
    );
  const C_KEYS = [
    'advisory',
    'alert',
    'english',
    'water',
    'pay',
    'tip',
    'plugs',
    'emergency',
    'drive',
    'watch',
    'rules',
    'dress',
    'health',
    'checked',
    'sources',
  ];
  for (const [k, g] of Object.entries(guide.countries)) {
    if (!used.has(k)) err(`guide: country "${k}" has no city`);
    for (const x of Object.keys(g)) if (!C_KEYS.includes(x)) err(`guide ${k}: unknown key ${x}`);
    for (const [x, m] of [
      ['english', 4],
      ['water', 3],
      ['pay', 3],
      ['watch', 3],
      ['advisory', 4],
    ])
      if (g[x]) scale(`${k}.${x}`, g[x], m);
    if (g.alert) {
      const a = g.alert,
        day = /^20\d\d-\d\d-\d\d$/;
      if (!(g.advisory?.[0] >= 3)) err(`guide ${k}: alert is only for advice level 3 or 4`);
      if (!day.test(a.updated) || !a.why) err(`guide ${k}: alert needs updated and why`);
      if (a.also && !/^https:/.test(a.also[1])) err(`guide ${k}: alert.also needs a link`);
    }
    if (g.drive && !['L', 'R'].includes(g.drive)) err(`guide ${k}: drive is L or R`);
    srcs(k, g.sources);
  }
  for (const k of used) if (!guide.countries[k]) warn(`guide: no country notes for ${k}`);
  const K = [
    'transit',
    'watch',
    'english',
    'views',
    'wildlife',
    'pack',
    'health',
    'rules',
    'checked',
    'sources',
  ];
  for (const [id, g] of Object.entries(guide.cities)) {
    if (!countryOf[id]) err(`guide: unknown city ${id}`);
    for (const x of Object.keys(g)) if (!K.includes(x)) err(`guide ${id}: unknown key ${x}`);
    if (g.transit) scale(`${id}.transit`, g.transit, 5);
    if (g.watch) scale(`${id}.watch`, g.watch, 3);
    for (const x of ['pack', 'rules'])
      if (g[x] && !Array.isArray(g[x])) err(`guide ${id}: ${x} is a list`);
    srcs(id, g.sources);
  }
  const missing = meta.cityOrder.filter((id) => !guide.cities[id]);
  if (missing.length)
    err(`guide: ${missing.length} cities have no city notes (${missing.slice(0, 5).join(', ')})`);
  // Words to say (data/phrases.json, src/say.js): every language named exists and has hello.
  const ph = await readJson('data/phrases.json');
  for (const [code, l] of Object.entries(ph.langs)) {
    if (!l.name || !l.voice) err(`phrases ${code}: needs name and voice`);
    if (!l.p?.hello) err(`phrases ${code}: needs hello`);
    for (const [k, v] of Object.entries(l.p || {}))
      if (!ph.phrases.includes(k) || !Array.isArray(v) || !v[0])
        err(`phrases ${code}.${k}: unknown word or empty`);
    // A line worth knowing about a word we teach (src/words.js).
    for (const [k, v] of Object.entries(l.n || {}))
      if (!['hello', 'thanks', 'sorry', 'no'].includes(k) || !l.p[k] || !v || v.length > 60)
        err(`phrases ${code}.n.${k}: a short line about a word we teach`);
  }
  for (const [where, codes] of [...Object.entries(ph.countries), ...Object.entries(ph.cities)]) {
    if (!used.has(where) && !countryOf[where]) err(`phrases: "${where}" is no country or city`);
    for (const code of codes) if (!ph.langs[code]) err(`phrases ${where}: no language ${code}`);
  }
  // My food card (src/food.js): a language either has every food word or none.
  const FOOD = [
    'dont',
    'allergic',
    'serious',
    'meat',
    'pork',
    'beef',
    'fish',
    'shell',
    'stock',
    'egg',
    'milk',
    'wheat',
    'peanut',
    'nuts',
    'sesame',
    'soy',
    'alcohol',
    'halal',
  ];
  const KITCHEN = ['life', 'clean', 'unsure'];
  for (const [code, l] of Object.entries(ph.langs))
    if (l.f)
      // The kitchen lines come together, only where their words were checked against a source.
      for (const k of [...new Set([...FOOD, ...Object.keys(l.f)])])
        if (KITCHEN.includes(k) && KITCHEN.every((x) => l.f[x])) continue;
        else if (!FOOD.includes(k) || typeof l.f[k] !== 'string' || !l.f[k])
          err(`phrases ${code}.f.${k}: unknown food word or empty`);
  // Words to show when unwell (src/help.js HP_FEEL): all eight, or none.
  const FEEL = ['hurt', 'fever', 'stomach', 'breath', 'allergy', 'ambulance', 'english', 'insured'];
  for (const [code, l] of Object.entries(ph.langs))
    if (l.h)
      for (const k of [...new Set([...FEEL, ...Object.keys(l.h)])])
        if (!(FEEL.includes(k) || k === 'severe') || typeof l.h[k] !== 'string' || !l.h[k])
          err(`phrases ${code}.h.${k}: unknown feel word or empty`);
}
// How eating works (data/food.json, src/food.js): per country, ordering rows and diet levels.
{
  const fd = await readJson('data/food.json'),
    gc = await readJson('data/guide.json'),
    ICONS = ['sign', 'friends', 'chat', 'coin', 'cup', 'card', 'list', 'clock', 'phone', 'food'],
    KEYS = ['how', 'veg', 'halal', 'gf', 'street', 'know', 'url'],
    lvl = (x) =>
      Array.isArray(x) &&
      [1, 2, 3].includes(x[0]) &&
      typeof x[1] === 'string' &&
      x[1].length <= 120;
  for (const [k, f] of Object.entries(fd.countries)) {
    if (!gc.countries[k]) err(`food: "${k}" is no country in the guide`);
    for (const x of Object.keys(f)) if (!KEYS.includes(x)) err(`food ${k}: unknown key ${x}`);
    if (!f.how?.length || f.how.length > 5) err(`food ${k}: 1-5 how rows`);
    for (const h of f.how || [])
      if (!ICONS.includes(h[0]) || typeof h[1] !== 'string' || h[1].length > 80)
        err(`food ${k}: how [icon, short words]`);
    for (const x of ['veg', 'halal', 'gf', 'street'])
      if (!lvl(f[x])) err(`food ${k}: ${x} [1-3, words]`);
    if (f.know && (typeof f.know !== 'string' || f.know.length > 120))
      err(`food ${k}: know is one line`);
    if (!/^https:\/\/en\.wikivoyage\.org\//.test(f.url || ''))
      err(`food ${k}: url is a Wikivoyage page`);
  }
}
// Read the menu (data/menu.json, src/menu.js): words to spot per language, dishes per country.
{
  const mn = await readJson('data/menu.json'),
    fd = await readJson('data/food.json'),
    dishPhotos = await readJson('data/dish-photos.json'),
    ph = await readJson('data/phrases.json'),
    SPOT = ['chicken', 'pork', 'beef', 'fish', 'shell', 'veg', 'egg', 'spicy'],
    TAGS = [...SPOT, 'peanut', 'nuts'],
    STEP_ICONS = ['coin', 'grid', 'receipt', 'card'],
    word = (w) =>
      Array.isArray(w) &&
      w.length >= 1 &&
      w.length <= 2 &&
      w.every((x) => typeof x === 'string' && x && x.length <= 32);
  for (const [code, l] of Object.entries(mn.langs)) {
    if (!ph.langs[code]) err(`menu: no phrases language ${code}`);
    for (const k of Object.keys(l))
      if (k !== 'note' && !SPOT.includes(k)) err(`menu ${code}: unknown word ${k}`);
    for (const k of SPOT) if (!word(l[k])) err(`menu ${code}.${k}: [local, easy way to say it?]`);
    if (l.note && (typeof l.note !== 'string' || l.note.length > 90))
      err(`menu ${code}: note is one short line`);
  }
  for (const [k, m] of Object.entries(mn.countries)) {
    // A country's dishes show inside its How eating works card, in its own language.
    if (!fd.countries[k]) err(`menu: "${k}" has no How eating works card`);
    if (!(ph.countries[k] || []).some((code) => mn.langs[code]))
      err(`menu ${k}: no spot words for its language`);
    if (!Array.isArray(m.dishes) || m.dishes.length < 4 || m.dishes.length > 8)
      err(`menu ${k}: 4-8 dishes`);
    for (const d of m.dishes || [])
      if (
        !d[0] ||
        typeof d[1] !== 'string' ||
        !d[2] ||
        d[2].length > 48 ||
        !Array.isArray(d[3]) ||
        d[3].some((t) => !TAGS.includes(t))
      )
        err(`menu ${k}: dish [local, latin, meaning <=48, tags] ${d[0]}`);
    // Each dish's own photo (scripts/dish-photos.mjs), saved locally with its credits.
    for (const d of m.dishes || []) {
      const ph = dishPhotos[dishSlug(k, d[1] || d[0])];
      if (!ph) err(`menu ${k}: no photo for ${d[1] || d[0]} (scripts/dish-photos.mjs)`);
      else if (!existsSync(path.join(root, ph.data)) || !ph.author || !ph.license || !ph.url)
        err(`menu ${k}: photo for ${d[1] || d[0]} needs a local file, author, licence and page`);
    }
    // Safe picks per diet: words to ask with (or a one-line note where the diet is easy) and
    // dishes that fit, each with its own credited photo.
    if (m.safe) {
      const DIETS = ['veg', 'vegan', 'halal', 'gf'],
        sf = m.safe;
      if (sf.lang && !mn.langs[sf.lang]) err(`menu ${k}: safe.lang ${sf.lang} has no spot words`);
      for (const dk of DIETS) {
        const a = sf.ask?.[dk];
        if (typeof a === 'string') {
          if (!a || a.length > 70) err(`menu ${k}: safe.ask.${dk} note <=70`);
        } else if (
          !Array.isArray(a) ||
          a.length !== 3 ||
          !a[0] ||
          typeof a[1] !== 'string' ||
          !a[2] ||
          a[2].length > 48
        )
          err(`menu ${k}: safe.ask.${dk} [local, say, en <=48]`);
      }
      if (!Array.isArray(sf.dishes) || sf.dishes.length < 3 || sf.dishes.length > 6)
        err(`menu ${k}: safe.dishes 3-6`);
      for (const d of sf.dishes || []) {
        if (
          !d[0] ||
          typeof d[1] !== 'string' ||
          !d[2] ||
          d[2].length > 48 ||
          !Array.isArray(d[3]) ||
          d[3].some((t) => !TAGS.includes(t)) ||
          !Array.isArray(d[4]) ||
          !d[4].length ||
          d[4].some((t) => !DIETS.includes(t))
        )
          err(`menu ${k}: safe dish [local, latin, meaning <=48, tags, diets] ${d[0]}`);
        // A vegan dish is veggie too; a dish with meat or fish can't be either.
        if (d[4]?.includes('vegan') && !d[4].includes('veg'))
          err(`menu ${k}: ${d[0]} vegan, not veg`);
        if (
          d[4]?.some((t) => t === 'veg' || t === 'vegan') &&
          d[3]?.some((t) => ['chicken', 'pork', 'beef', 'fish', 'shell'].includes(t))
        )
          err(`menu ${k}: ${d[0]} has meat or fish but is marked veggie`);
        if (d[4]?.includes('vegan') && d[3]?.includes('egg'))
          err(`menu ${k}: ${d[0]} vegan with egg`);
        if (d[4]?.includes('halal') && d[3]?.includes('pork'))
          err(`menu ${k}: ${d[0]} halal with pork`);
        const ph = dishPhotos[dishSlug(k, d[1] || d[0])];
        if (!ph) err(`menu ${k}: no photo for safe pick ${d[1] || d[0]} (scripts/dish-photos.mjs)`);
        else if (!existsSync(path.join(root, ph.data)) || !ph.author || !ph.license || !ph.url)
          err(`menu ${k}: photo for ${d[1] || d[0]} needs a local file, author, licence and page`);
      }
      // The same dish says the same nuts in both lists: a missing one could hurt someone.
      for (const d of sf.dishes || []) {
        const twin = (m.dishes || []).find((x) => x[0] === d[0]);
        for (const n of ['peanut', 'nuts'])
          if (twin && twin[3].includes(n) !== d[3].includes(n))
            err(`menu ${k}: ${d[0]} ${n} in one list only`);
      }
      for (const d of [...(m.dishes || []), ...(sf.dishes || [])])
        if (/peanut/i.test(d[2]) && !d[3].includes('peanut'))
          err(`menu ${k}: ${d[0]} needs the peanut mark`);
      // Every diet has at least one dish, unless it is easy there.
      for (const dk of DIETS)
        if (
          typeof sf.ask?.[dk] !== 'string' &&
          dk !== 'gf' &&
          !(sf.dishes || []).some((d) => d[4]?.includes(dk))
        )
          err(`menu ${k}: no safe pick for ${dk}`);
    }
    if (m.steps) {
      if (!m.steps.title || !m.steps.rows?.length || m.steps.rows.length > 3)
        err(`menu ${k}: steps title + 1-3 rows`);
      for (const r of m.steps.rows || [])
        if (!STEP_ICONS.includes(r[0]) || !r[1] || r[1].length > 70)
          err(`menu ${k}: step [icon, words <=70]`);
      for (const w of m.steps.words || [])
        if (w.length !== 3 || !w[0] || !w[2]) err(`menu ${k}: step word [local, say, en]`);
    }
  }
}
// After dark (data/safe.json, src/safe.js): every guide country has a night level and a ride
// home; tricks use icons the app draws and stay short.
{
  const sf = await readJson('data/safe.json'),
    gc = await readJson('data/guide.json'),
    meta = await readJson('data/meta.json'),
    ICONS = [
      'sign',
      'friends',
      'coin',
      'cup',
      'card',
      'taxi',
      'car',
      'bag',
      'phone',
      'map',
      'shirt',
      'walk',
    ],
    tricks = (w, t) => {
      if (!Array.isArray(t) || !t.length || t.length > 3) return err(`${w}: 1-3 tricks`);
      for (const x of t)
        if (
          !ICONS.includes(x[0]) ||
          typeof x[1] !== 'string' ||
          x[1].length > 32 ||
          typeof x[2] !== 'string' ||
          x[2].length > 130
        )
          err(`${w}: trick [icon, short name, one line]`);
    };
  if (!sf.checked) err('safe: no checked date');
  for (const k of Object.keys(gc.countries)) if (!sf.countries[k]) err(`safe: no entry for ${k}`);
  for (const [k, v] of Object.entries(sf.countries)) {
    if (![1, 2, 3].includes(v.night)) err(`safe ${k}: night 1-3`);
    if (typeof v.ride !== 'string' || !v.ride || v.ride.length > 90)
      err(`safe ${k}: ride, one line`);
    if (v.tricks) tricks(`safe ${k}`, v.tricks);
  }
  const ids = new Set(meta.cityOrder);
  for (const [id, v] of Object.entries(sf.cities)) {
    if (!ids.has(id)) err(`safe: no city ${id}`);
    for (const x of Object.keys(v))
      if (!['night', 'ride', 'dark', 'tricks'].includes(x)) err(`safe ${id}: unknown key ${x}`);
    if (v.night && ![1, 2, 3].includes(v.night)) err(`safe ${id}: night 1-3`);
    if (v.dark && (typeof v.dark !== 'string' || v.dark.length > 100))
      err(`safe ${id}: dark, one line`);
    if (v.tricks) tricks(`safe ${id}`, v.tricks);
  }
  // A city's trick and its country's can't be the same trick under two names: the app drops
  // a country trick only when the name matches exactly ("Tea house" vs "Tea house trick").
  const cityCountry = Object.fromEntries(
    await Promise.all(
      Object.keys(sf.cities).map(async (id) => [
        id,
        (await readJson(`data/cities/${id}.json`)).country,
      ]),
    ),
  );
  const low = (x) => x.toLowerCase();
  for (const [id, v] of Object.entries(sf.cities))
    for (const [, a] of v.tricks || [])
      for (const [, b] of sf.countries[cityCountry[id]]?.tricks || [])
        if (a !== b && (low(a).includes(low(b)) || low(b).includes(low(a))))
          err(`safe ${id}: trick "${a}" doubles the country's "${b}"; use one name`);
}
// On your own (data/solo.json, src/solo.js): every guide country says how easy eating alone is
// and where a lone diner fits in; the places easy alone are eat places of that city.
{
  const so = await readJson('data/solo.json'),
    gc = await readJson('data/guide.json'),
    meta = await readJson('data/meta.json'),
    ids = new Set(meta.cityOrder),
    line = (w, k, v, n) =>
      v !== undefined &&
      (typeof v !== 'string' || !v || v.length > n) &&
      err(`${w}: ${k}, one short line`);
  if (!so.checked) err('solo: no checked date');
  for (const k of Object.keys(gc.countries)) if (!so.countries[k]) err(`solo: no entry for ${k}`);
  for (const [k, v] of Object.entries(so.countries)) {
    if (![1, 2, 3].includes(v.eat)) err(`solo ${k}: eat 1-3`);
    if (!v.seat) err(`solo ${k}: no seat`);
    line(`solo ${k}`, 'seat', v.seat, 64);
    line(`solo ${k}`, 'meet', v.meet, 64);
  }
  for (const [id, v] of Object.entries(so.cities)) {
    if (!ids.has(id)) err(`solo: no city ${id}`);
    for (const x of Object.keys(v))
      if (!['eat', 'seat', 'meet'].includes(x)) err(`solo ${id}: unknown key ${x}`);
    if (v.eat && ![1, 2, 3].includes(v.eat)) err(`solo ${id}: eat 1-3`);
    line(`solo ${id}`, 'seat', v.seat, 64);
    line(`solo ${id}`, 'meet', v.meet, 64);
  }
  for (const [id, list] of Object.entries(so.places)) {
    if (!ids.has(id)) {
      err(`solo: no city ${id}`);
      continue;
    }
    const eats = new Set(
      (await readJson(`data/cities/${id}.json`)).items
        .filter((p) => p.kind === 'eat')
        .map((p) => p.id),
    );
    for (const pid of list) if (!eats.has(pid)) err(`solo ${id}: ${pid} is no eat place there`);
  }
}
// Toilets and water (data/loo.json, src/loo.js): every guide country says whether toilets cost,
// what shape they are and where the paper goes; a fee comes with its usual amount.
{
  const lo = await readJson('data/loo.json'),
    gc = await readJson('data/guide.json'),
    meta = await readJson('data/meta.json'),
    ids = new Set(meta.cityOrder),
    line = (w, k, v, n) =>
      v !== undefined &&
      (typeof v !== 'string' || !v || v.length > n) &&
      err(`${w}: ${k}, one short line`);
  if (!lo.checked) err('loo: no checked date');
  for (const k of Object.keys(gc.countries)) if (!lo.countries[k]) err(`loo: no entry for ${k}`);
  for (const [k, v] of Object.entries(lo.countries)) {
    if (!gc.countries[k]) err(`loo: ${k} is no guide country`);
    for (const x of Object.keys(v))
      if (!['pay', 'coin', 'seat', 'bin', 'tissue', 'wash', 'find', 'refill'].includes(x))
        err(`loo ${k}: unknown key ${x}`);
    if (![0, 1, 2].includes(v.pay)) err(`loo ${k}: pay 0-2`);
    if (v.pay === 2 && !v.coin) err(`loo ${k}: an often-paid toilet needs its coin`);
    if (![1, 2, 3].includes(v.seat)) err(`loo ${k}: seat 1-3`);
    if (v.wash && !['washlet', 'hose', 'bidet'].includes(v.wash)) err(`loo ${k}: wash`);
    for (const b of ['bin', 'tissue'])
      if (v[b] !== undefined && v[b] !== true) err(`loo ${k}: ${b} true or left out`);
    if (!v.find) err(`loo ${k}: no find`);
    line(`loo ${k}`, 'find', v.find, 64);
    line(`loo ${k}`, 'refill', v.refill, 64);
    line(`loo ${k}`, 'coin', v.coin, 32);
  }
  for (const [id, v] of Object.entries(lo.cities)) {
    if (!ids.has(id)) err(`loo: no city ${id}`);
    for (const x of Object.keys(v))
      if (!['find', 'refill'].includes(x)) err(`loo ${id}: unknown key ${x}`);
    line(`loo ${id}`, 'find', v.find, 64);
    line(`loo ${id}`, 'refill', v.refill, 64);
  }
}
// Clean clothes (data/wash.json, src/wash.js): every guide country says the usual way to wash,
// how clothes dry, and a rough price range (US dollars) per load, kilo, bag or piece.
{
  const cw = await readJson('data/wash.json'),
    gc = await readJson('data/guide.json');
  if (!cw.checked) err('wash: no checked date');
  for (const k of Object.keys(gc.countries)) if (!cw.countries[k]) err(`wash: no entry for ${k}`);
  for (const [k, v] of Object.entries(cw.countries)) {
    if (!gc.countries[k]) err(`wash: ${k} is no guide country`);
    for (const x of Object.keys(v))
      if (!['way', 'also', 'dry', 'usd', 'per', 'note'].includes(x))
        err(`wash ${k}: unknown key ${x}`);
    const ways = ['coin', 'drop', 'stay'];
    if (!ways.includes(v.way)) err(`wash ${k}: way coin, drop or stay`);
    if (v.also !== undefined && (!ways.includes(v.also) || v.also === v.way))
      err(`wash ${k}: also is a second, different way`);
    if (![0, 1, 2].includes(v.dry)) err(`wash ${k}: dry 0-2`);
    if (!['load', 'kg', 'bag', 'piece'].includes(v.per))
      err(`wash ${k}: per load, kg, bag or piece`);
    if (
      !Array.isArray(v.usd) ||
      v.usd.length !== 2 ||
      !(v.usd[0] > 0) ||
      v.usd[1] < v.usd[0] ||
      v.usd[1] > 40
    )
      err(`wash ${k}: usd [low, high], a rough price`);
    if (v.note !== undefined && (typeof v.note !== 'string' || !v.note || v.note.length > 64))
      err(`wash ${k}: note, one short line`);
  }
}
// Bites and bugs (data/bugs.json, src/bugs.js): every guide country gives its mosquito level;
// malaria comes with where, and stays in step with the country's health line.
{
  const bb = await readJson('data/bugs.json'),
    gc = await readJson('data/guide.json');
  if (!bb.checked) err('bugs: no checked date');
  for (const k of Object.keys(gc.countries)) if (!bb.countries[k]) err(`bugs: no entry for ${k}`);
  for (const [k, v] of Object.entries(bb.countries)) {
    if (!gc.countries[k]) err(`bugs: ${k} is no guide country`);
    for (const x of Object.keys(v))
      if (!['mos', 'malaria', 'tick', 'rabies', 'sea', 'note'].includes(x))
        err(`bugs ${k}: unknown key ${x}`);
    if (![0, 1, 2, 3].includes(v.mos)) err(`bugs ${k}: mos 0-3`);
    if (v.mos === 3 && !v.malaria) err(`bugs ${k}: mos 3 is for malaria, so say where`);
    if (v.malaria && v.mos < 2) err(`bugs ${k}: malaria goes with mos 2 or 3`);
    for (const b of ['tick', 'rabies', 'sea'])
      if (v[b] !== undefined && v[b] !== true) err(`bugs ${k}: ${b} true or left out`);
    for (const t of ['malaria', 'note'])
      if (v[t] !== undefined && (typeof v[t] !== 'string' || !v[t] || v[t].length > 64))
        err(`bugs ${k}: ${t}, one short line`);
    const health = gc.countries[k].health || '';
    if (/malaria/i.test(health) !== Boolean(v.malaria))
      err(`bugs ${k}: malaria here and in the guide's health line disagree`);
  }
}
// Hazy air (data/air.json, src/air.js): areas name real cities, a kind with a drawing, months
// 1-12 with the peak among them, a level, and short words that fit a tile.
{
  const aq = await readJson('data/air.json'),
    ids = new Set((await readdir('data/cities')).map((f) => f.replace(/\.json$/, '')));
  if (!aq.checked) err('air: no checked date');
  const seen = new Set();
  for (const a of aq.areas || []) {
    const k = a.id || '?';
    if (seen.has(k)) err(`air ${k}: id used twice`);
    seen.add(k);
    for (const x of Object.keys(a))
      if (!['id', 'kind', 'title', 'note', 'm', 'peak', 'lvl', 'some', 'cities', 'src'].includes(x))
        err(`air ${k}: unknown key ${x}`);
    if (!['smoke', 'smog', 'dust'].includes(a.kind)) err(`air ${k}: kind smoke, smog or dust`);
    if (![1, 2].includes(a.lvl)) err(`air ${k}: lvl 1 or 2`);
    if (
      !Array.isArray(a.m) ||
      !a.m.length ||
      a.m.some((m) => !Number.isInteger(m) || m < 1 || m > 12)
    )
      err(`air ${k}: months 1-12`);
    if (a.peak !== undefined && !a.m?.includes(a.peak)) err(`air ${k}: peak is one of its months`);
    if (a.some !== undefined && a.some !== true) err(`air ${k}: some true or left out`);
    for (const t of ['title', 'note'])
      if (typeof a[t] !== 'string' || !a[t] || a[t].length > 48)
        err(`air ${k}: ${t}, one short line`);
    if (!a.cities?.length) err(`air ${k}: no cities`);
    for (const c of a.cities || []) if (!ids.has(c)) err(`air ${k}: no city ${c}`);
    if (a.src && !(a.src.length === 2 && /^https:\/\//.test(a.src[1])))
      err(`air ${k}: src [title, https url]`);
  }
}
// LGBTQ+ travellers (data/lgbtq.json, src/lgbtq.js): every guide country has a level 0-3, a
// short note at most; city lines name real cities.
{
  const lq = await readJson('data/lgbtq.json'),
    gc = await readJson('data/guide.json'),
    ids = new Set((await readdir('data/cities')).map((f) => f.replace(/\.json$/, '')));
  if (!lq.checked) err('lgbtq: no checked date');
  for (const k of Object.keys(gc.countries)) if (!lq.countries[k]) err(`lgbtq: no entry for ${k}`);
  for (const [k, v] of Object.entries(lq.countries)) {
    if (!gc.countries[k]) err(`lgbtq: ${k} is no guide country`);
    for (const x of Object.keys(v))
      if (!['lvl', 'note'].includes(x)) err(`lgbtq ${k}: unknown key ${x}`);
    if (![0, 1, 2, 3].includes(v.lvl)) err(`lgbtq ${k}: lvl 0-3`);
    if (v.note !== undefined && (typeof v.note !== 'string' || !v.note || v.note.length > 64))
      err(`lgbtq ${k}: note, one short line`);
  }
  for (const [id, t] of Object.entries(lq.cities || {})) {
    if (!ids.has(id)) err(`lgbtq: no city ${id}`);
    if (typeof t !== 'string' || !t || t.length > 64) err(`lgbtq ${id}: one short line`);
  }
}
// A drink here (data/drink.json, src/drink.js): every guide country, known laws and street
// words, ages 16-21, short lines; city lines name real cities.
{
  const dk = await readJson('data/drink.json'),
    gc = await readJson('data/guide.json'),
    ids = new Set((await readdir('data/cities')).map((f) => f.replace(/\.json$/, '')));
  const short = (k, x, t, n) =>
    t !== undefined &&
    (typeof t !== 'string' || !t || t.length > n) &&
    err(`drink ${k}: ${x} too long`);
  if (!dk.checked) err('drink: no checked date');
  for (const k of Object.keys(gc.countries)) if (!dk.countries[k]) err(`drink: no entry for ${k}`);
  for (const [k, v] of Object.entries(dk.countries)) {
    if (!gc.countries[k]) err(`drink: ${k} is no guide country`);
    for (const x of Object.keys(v))
      if (!['age', 'ageNote', 'law', 'street', 'shop', 'note', 'fake', 'ram'].includes(x))
        err(`drink ${k}: unknown key ${x}`);
    if (!['open', 'licensed', 'resort', 'none'].includes(v.law)) err(`drink ${k}: law`);
    if (v.law !== 'none') {
      if (!Number.isInteger(v.age) || v.age < 16 || v.age > 21) err(`drink ${k}: age 16-21`);
      if (!['ok', 'some', 'no'].includes(v.street)) err(`drink ${k}: street ok|some|no`);
    }
    short(k, 'ageNote', v.ageNote, 32);
    short(k, 'shop', v.shop, 48);
    short(k, 'note', v.note, 64);
  }
  for (const [id, t] of Object.entries(dk.cities || {})) {
    if (!ids.has(id)) err(`drink: no city ${id}`);
    short(id, 'line', t, 64);
  }
  for (const id of dk.ramSkip || []) if (!ids.has(id)) err(`drink: no city ${id}`);
}
// Smoking and vapes (data/smoke.json, src/smoke.js): guide countries, known vape words, short
// lines; city lines name real cities.
{
  const sm = await readJson('data/smoke.json'),
    gc = await readJson('data/guide.json'),
    ids = new Set((await readdir('data/cities')).map((f) => f.replace(/\.json$/, '')));
  if (!sm.checked) err('smoke: no checked date');
  for (const [k, v] of Object.entries(sm.countries)) {
    if (!gc.countries[k]) err(`smoke: ${k} is no guide country`);
    for (const x of Object.keys(v))
      if (!['vape', 'smoke'].includes(x)) err(`smoke ${k}: unknown key ${x}`);
    if (v.vape !== undefined && !['no', 'sale', 'rx'].includes(v.vape))
      err(`smoke ${k}: vape no|sale|rx`);
    if (v.smoke !== undefined && (typeof v.smoke !== 'string' || !v.smoke || v.smoke.length > 64))
      err(`smoke ${k}: smoke, one short line`);
    if (!v.vape && !v.smoke) err(`smoke ${k}: nothing to say`);
  }
  for (const [id, t] of Object.entries(sm.cities || {})) {
    if (!ids.has(id)) err(`smoke: no city ${id}`);
    if (typeof t !== 'string' || !t || t.length > 64) err(`smoke ${id}: one short line`);
  }
}
// Food in your bag (data/bag.json, src/bag.js): guide countries, lvl 1|2, known words, short
// lines; city lines name real cities.
{
  const bg = await readJson('data/bag.json'),
    gc = await readJson('data/guide.json'),
    ids = new Set((await readdir('data/cities')).map((f) => f.replace(/\.json$/, ''))),
    words = ['no', 'declare', 'ok'];
  if (!bg.checked) err('bag: no checked date');
  for (const [k, v] of Object.entries(bg.countries)) {
    if (!gc.countries[k]) err(`bag: ${k} is no guide country`);
    for (const x of Object.keys(v))
      if (!['lvl', 'meat', 'dairy', 'fruit', 'fine', 'note'].includes(x))
        err(`bag ${k}: unknown key ${x}`);
    if (![1, 2].includes(v.lvl)) err(`bag ${k}: lvl 1|2`);
    for (const x of ['meat', 'dairy', 'fruit'])
      if (!words.includes(v[x])) err(`bag ${k}: ${x} no|declare|ok`);
    for (const [x, n] of [
      ['fine', 48],
      ['note', 72],
    ])
      if (v[x] !== undefined && (typeof v[x] !== 'string' || !v[x] || v[x].length > n))
        err(`bag ${k}: ${x} too long`);
  }
  for (const [id, t] of Object.entries(bg.cities || {})) {
    if (!ids.has(id)) err(`bag: no city ${id}`);
    if (typeof t !== 'string' || !t || t.length > 64) err(`bag ${id}: one short line`);
  }
}
// Animals around (data/wild.json, src/wild.js): real cities, kinds src/wild.js draws, gaps in
// metres, short lines.
{
  const wd = await readJson('data/wild.json'),
    ids = new Set((await readdir('data/cities')).map((f) => f.replace(/\.json$/, ''))),
    js = await readFile(path.join(root, 'src/wild.js'), 'utf8'),
    kinds = new Set(
      [...js.slice(js.indexOf('const WD_KIND')).matchAll(/^  (\w+): \[$/gm)].map((m) => m[1]),
    );
  if (!wd.checked) err('wild: no checked date');
  for (const [id, list] of Object.entries(wd.cities)) {
    if (!ids.has(id)) err(`wild: no city ${id}`);
    if (!Array.isArray(list) || !list.length) err(`wild ${id}: a list`);
    for (const [kind, gap, line] of list || []) {
      if (!kinds.has(kind)) err(`wild ${id}: unknown kind ${kind}`);
      if (gap !== '' && !/^\d+ m$/.test(gap)) err(`wild ${id}: gap like '91 m' or ''`);
      if (typeof line !== 'string' || !line || line.length > 56)
        err(`wild ${id}: line, one short do`);
    }
  }
  for (const id of wd.spray || []) if (!wd.cities[id]) err(`wild: spray city ${id} has no animals`);
}
// If there's a strike (data/strike.json, src/strike.js): guide countries, often 1|2, short
// lines, https links.
{
  const st = await readJson('data/strike.json'),
    gc = await readJson('data/guide.json');
  if (!st.checked) err('strike: no checked date');
  for (const [k, v] of Object.entries(st.countries)) {
    if (!gc.countries[k]) err(`strike: ${k} is no guide country`);
    for (const x of Object.keys(v))
      if (!['often', 'min', 'look', 'note'].includes(x)) err(`strike ${k}: unknown key ${x}`);
    if (![1, 2].includes(v.often)) err(`strike ${k}: often 1|2`);
    if (typeof v.min !== 'string' || !v.min || v.min.length > 56) err(`strike ${k}: min, short`);
    if (v.note !== undefined && (typeof v.note !== 'string' || !v.note || v.note.length > 72))
      err(`strike ${k}: note, one short line`);
    if (!Array.isArray(v.look) || !v.look[0] || !/^https:\/\//.test(v.look[1] || ''))
      err(`strike ${k}: look [title, https url]`);
  }
}
// When things open (data/hours.json, src/hours.js): every guide country, meals in order and
// inside 0-24, a shop gap inside shop hours, short lines.
{
  const oh = await readJson('data/hours.json'),
    gc = await readJson('data/guide.json');
  if (!oh.checked) err('hours: no checked date');
  for (const k of Object.keys(gc.countries)) if (!oh.countries[k]) err(`hours: ${k} has no hours`);
  const span = (r, lo = 0) =>
    Array.isArray(r) &&
    r.length === 2 &&
    r.every(Number.isFinite) &&
    r[0] >= lo &&
    r[0] < r[1] &&
    r[1] <= 24;
  for (const [k, v] of Object.entries(oh.countries)) {
    if (!gc.countries[k]) err(`hours: ${k} is no guide country`);
    for (const x of Object.keys(v))
      if (!['b', 'l', 'd', 'k', 's', 'g', 'mid', 'note'].includes(x))
        err(`hours ${k}: unknown key ${x}`);
    for (const x of ['b', 'l', 'd', 's'])
      if (!span(v[x], 5)) err(`hours ${k}: ${x} [from, to] in 5-24`);
    if (!(v.b?.[1] <= v.l?.[0] + 0.5 && v.l?.[1] <= v.d?.[0]))
      err(`hours ${k}: meals out of order`);
    if (v.k !== undefined && ![0, 1].includes(v.k)) err(`hours ${k}: k 0|1`);
    if (v.g !== undefined && !(span(v.g) && v.g[0] > v.s[0] && v.g[1] < v.s[1]))
      err(`hours ${k}: g inside shop hours`);
    for (const [x, n] of [
      ['mid', 56],
      ['note', 72],
    ])
      if (v[x] !== undefined && (typeof v[x] !== 'string' || !v[x] || v[x].length > n))
        err(`hours ${k}: ${x}, one short line`);
    if (v.mid && !v.k) err(`hours ${k}: mid only where kitchens close (k)`);
  }
}
// Pharmacy and doctor (data/care.json, src/care.js): every guide country, a sign word and kind,
// p 1-3, short lines.
{
  const ph = await readJson('data/care.json'),
    gc = await readJson('data/guide.json');
  if (!ph.checked) err('care: no checked date');
  for (const k of Object.keys(gc.countries)) if (!ph.countries[k]) err(`care: ${k} has no entry`);
  for (const [k, v] of Object.entries(ph.countries)) {
    if (!gc.countries[k]) err(`care: ${k} is no guide country`);
    for (const x of Object.keys(v))
      if (!['w', 'k', 'p', 'n', 'd', 'ask', 'note'].includes(x)) err(`care ${k}: unknown key ${x}`);
    if (v.ask !== undefined && (typeof v.ask !== 'string' || !v.ask || v.ask.length > 40))
      err(`care ${k}: ask, a short name`);
    if (typeof v.w !== 'string' || !v.w || v.w.length > 14) err(`care ${k}: w, the sign word`);
    if (!['cross', 'a', 'word'].includes(v.k)) err(`care ${k}: k cross|a|word`);
    if (![1, 2, 3].includes(v.p)) err(`care ${k}: p 1-3`);
    for (const [x, n] of [
      ['n', 56],
      ['d', 56],
      ['note', 72],
    ])
      if (
        (x !== 'note' || v[x] !== undefined) &&
        (typeof v[x] !== 'string' || !v[x] || v[x].length > n)
      )
        err(`care ${k}: ${x}, one short line (${n})`);
  }
}
// Flying a drone (data/drone.json, src/drone.js): every guide country once, known words, short
// lines, official pages only on https. Drone facts live here, not in the guide's rules.
{
  const dr = await readJson('data/drone.json'),
    gc = await readJson('data/guide.json');
  if (!dr.checked) err('drone: no checked date');
  for (const k of Object.keys(gc.countries)) if (!dr.countries[k]) err(`drone: no entry for ${k}`);
  for (const [k, v] of Object.entries(dr.countries)) {
    if (!gc.countries[k]) err(`drone: ${k} is no guide country`);
    for (const x of Object.keys(v))
      if (!['d', 'w', 'eu', 'note', 'park', 'src'].includes(x)) err(`drone ${k}: unknown key ${x}`);
    if (!['no', 'permit', 'small', 'rules'].includes(v.d))
      err(`drone ${k}: d no|permit|small|rules`);
    if (v.w !== undefined && (v.d !== 'rules' || ![0, 100, 250].includes(v.w)))
      err(`drone ${k}: w 0, 100 or 250, only with rules`);
    if (v.eu && v.d !== 'rules') err(`drone ${k}: eu only with rules`);
    for (const f of ['note', 'park'])
      if (v[f] !== undefined && (typeof v[f] !== 'string' || !v[f] || v[f].length > 64))
        err(`drone ${k}: ${f}, one short line`);
    if (v.src !== undefined && !/^https:\/\//.test(v.src)) err(`drone ${k}: src https`);
  }
  for (const [k, v] of Object.entries(gc.countries))
    for (const r of v.rules || [])
      if (/drone/i.test(r)) err(`guide ${k}: drone rule belongs in data/drone.json: ${r}`);
}
// Hay fever (data/pollen.json, src/pollen.js): guide countries and real cities, known kinds,
// months 1-12.
{
  const po = await readJson('data/pollen.json'),
    gc = await readJson('data/guide.json'),
    ids = new Set((await readdir('data/cities')).map((f) => f.replace(/\.json$/, ''))),
    kinds = ['cedar', 'tree', 'birch', 'grass', 'olive', 'ragweed'];
  const list = (k, l) => {
    if (!Array.isArray(l)) return err(`pollen ${k}: a list`);
    for (const [kind, m] of l) {
      if (!kinds.includes(kind)) err(`pollen ${k}: unknown kind ${kind}`);
      if (!Array.isArray(m) || !m.length || m.some((x) => !Number.isInteger(x) || x < 1 || x > 12))
        err(`pollen ${k}: months 1-12`);
    }
  };
  for (const [k, l] of Object.entries(po.countries)) {
    if (!gc.countries[k]) err(`pollen: ${k} is no guide country`);
    list(k, l);
  }
  for (const [k, l] of Object.entries(po.cities || {})) {
    if (!ids.has(k)) err(`pollen: no city ${k}`);
    list(k, l);
  }
  for (const [k, t] of Object.entries(po.notes || {}))
    if ((!gc.countries[k] && !ids.has(k)) || typeof t !== 'string' || t.length > 80)
      err(`pollen note ${k}: a country or city, one short line`);
}
// If the ground shakes (data/quake.json, src/quake.js): only guide countries, each with how often
// it shakes; an app comes with its name and an https address.
{
  const qk = await readJson('data/quake.json'),
    gc = await readJson('data/guide.json');
  if (!qk.checked) err('quake: no checked date');
  const inCountry = {};
  for (const f of await readdir(path.join(root, 'data/cities'))) {
    const c = await readJson(`data/cities/${f}`);
    (inCountry[c.country] ||= new Set()).add(c.id);
  }
  // Each city's own changes are checked like a country, after merging (null removes a key).
  const each = [];
  for (const [k, v] of Object.entries(qk.countries)) {
    if (!gc.countries[k]) err(`quake: ${k} is no guide country`);
    for (const x of Object.keys(v))
      if (!['q', 'coast', 'fire', 'alert', 'app', 'note', 'only', 'skip', 'cities'].includes(x))
        err(`quake ${k}: unknown key ${x}`);
    for (const id of [...(v.only || []), ...(v.skip || []), ...Object.keys(v.cities || {})])
      if (!inCountry[k]?.has(id)) err(`quake ${k}: ${id} is no city in ${k}`);
    for (const [id, o] of Object.entries(v.cities || {})) {
      if (v.only && !v.only.includes(id)) err(`quake ${k}: ${id} changed but not in only`);
      const m = { ...v, ...o };
      for (const x of Object.keys(m)) if (m[x] === null) delete m[x];
      each.push([`${k} ${id}`, m]);
    }
    each.push([k, v]);
  }
  for (const [k, v] of each) {
    if (![1, 2, 3].includes(v.q)) err(`quake ${k}: q 1-3`);
    for (const b of ['coast', 'fire'])
      if (v[b] !== undefined && v[b] !== true) err(`quake ${k}: ${b} true or left out`);
    for (const t of ['alert', 'note'])
      if (v[t] !== undefined && (typeof v[t] !== 'string' || !v[t] || v[t].length > 64))
        err(`quake ${k}: ${t}, one short line`);
    if (v.app && !(v.app.length === 2 && v.app[0] && /^https:\/\//.test(v.app[1])))
      err(`quake ${k}: app [name, https address]`);
  }
}
// At the beach (data/beach.json, src/beach.js): every guide country says which flags it uses and
// when lifeguards are on; city notes only for real cities.
{
  const bc = await readJson('data/beach.json'),
    gc = await readJson('data/guide.json'),
    meta = await readJson('data/meta.json'),
    ids = new Set(meta.cityOrder),
    short = (w, t, v) =>
      v !== undefined &&
      (typeof v !== 'string' || !v || v.length > 64) &&
      err(`${w}: ${t}, one short line`);
  if (!bc.checked) err('beach: no checked date');
  for (const k of Object.keys(gc.countries)) if (!bc.countries[k]) err(`beach: no entry for ${k}`);
  for (const [k, v] of Object.entries(bc.countries)) {
    if (!gc.countries[k]) err(`beach: ${k} is no guide country`);
    for (const x of Object.keys(v))
      if (!['flags', 'guard', 'note', 'reef'].includes(x)) err(`beach ${k}: unknown key ${x}`);
    if (!['between', 'colour'].includes(v.flags)) err(`beach ${k}: flags between or colour`);
    if (!v.guard) err(`beach ${k}: no guard`);
    for (const t of ['guard', 'note', 'reef']) short(`beach ${k}`, t, v[t]);
  }
  for (const [id, v] of Object.entries(bc.cities)) {
    if (!ids.has(id)) err(`beach: no city ${id}`);
    for (const x of Object.keys(v))
      if (!['lake', 'reef'].includes(x)) err(`beach ${id}: unknown key ${x}`);
    if (v.lake !== undefined && v.lake !== true) err(`beach ${id}: lake true or left out`);
    short(`beach ${id}`, 'reef', v.reef);
  }
}
// Driving here (data/drive.json, src/drive.js): every guide country says which side cars keep
// (the same as the quick guide), what a Canadian licence needs, and a few short lines.
{
  const dv = await readJson('data/drive.json'),
    gc = await readJson('data/guide.json'),
    meta = await readJson('data/meta.json'),
    ids = new Set(meta.cityOrder),
    line = (w, k, v, n) =>
      v !== undefined &&
      (typeof v !== 'string' || !v || v.length > n) &&
      err(`${w}: ${k}, one short line`);
  if (!dv.checked) err('drive: no checked date');
  for (const k of Object.keys(gc.countries)) if (!dv.countries[k]) err(`drive: no entry for ${k}`);
  for (const [k, v] of Object.entries(dv.countries)) {
    if (!gc.countries[k]) err(`drive: ${k} is no guide country`);
    for (const x of Object.keys(v))
      if (!['side', 'p', 'hire', 'note', 'u', 'sp', 'bac', 'toll', 'rules', 'cross'].includes(x))
        err(`drive ${k}: unknown key ${x}`);
    if (v.side !== gc.countries[k].drive) err(`drive ${k}: side differs from the quick guide`);
    if (![0, 1, 2, 3].includes(v.p)) err(`drive ${k}: p 0-3`);
    if (v.hire !== undefined && v.hire !== true) err(`drive ${k}: hire true or left out`);
    if (v.u !== undefined && v.u !== 'mph') err(`drive ${k}: u is mph or left out`);
    if (v.sp && !(v.sp.length === 2 && v.sp.every(Number.isInteger) && v.sp[0] < v.sp[1]))
      err(`drive ${k}: sp [town, fastest road]`);
    if (v.bac !== undefined && ![0, 1, 2].includes(v.bac)) err(`drive ${k}: bac 0-2`);
    if (v.toll !== undefined && ![0, 1, 2, 3].includes(v.toll)) err(`drive ${k}: toll 0-3`);
    line(`drive ${k}`, 'note', v.note, 56);
    line(`drive ${k}`, 'cross', v.cross, 72);
    if (v.rules && (!Array.isArray(v.rules) || v.rules.length > 2))
      err(`drive ${k}: up to 2 rules`);
    for (const r of v.rules || []) line(`drive ${k}`, 'rule', r, 72);
  }
  for (const [id, v] of Object.entries(dv.cities)) {
    if (!ids.has(id)) err(`drive: no city ${id}`);
    for (const x of Object.keys(v))
      if (!['car', 'carNote'].includes(x)) err(`drive ${id}: unknown key ${x}`);
    if (v.car !== undefined && ![0, 1, 2].includes(v.car)) err(`drive ${id}: car 0-2`);
    line(`drive ${id}`, 'carNote', v.carNote, 64);
  }
  for (const [k, v] of Object.entries(dv.home || {}))
    if (!['L', 'R'].includes(v.side) || ![0, 1, 2].includes(v.bac)) err(`drive home ${k}`);
}
// Checking in (data/room.json, src/room.js): every guide country has an entry; hours are whole
// hours, taxes say how much and per what with a source, room norms are known keys, lines are short.
{
  const rm = await readJson('data/room.json'),
    gc = await readJson('data/guide.json'),
    meta = await readJson('data/meta.json'),
    ids = new Set(meta.cityOrder),
    NORMS = [
      'plus',
      'hold',
      'shoes',
      'kit',
      'brush',
      'small',
      'quiet',
      'beds',
      'kettle',
      'nokettle',
      'floor0',
      'cloth',
    ],
    short = (w, v, n) =>
      (typeof v !== 'string' || !v || v.length > n) && err(`${w}: one short line`);
  const tax = (w, t) => {
    if (t === 1) return;
    if (!t || typeof t !== 'object') return err(`${w}: tax is 1 or {amt, per, src}`);
    for (const x of Object.keys(t))
      if (!['amt', 'per', 'how', 'src', 'note'].includes(x)) err(`${w}: tax key ${x}`);
    short(`${w} tax amt`, t.amt, 24);
    if (!['pp', 'room', 'pct', 'trip'].includes(t.per)) err(`${w}: tax per pp|room|pct|trip`);
    if (t.how !== undefined && t.how !== 'online') err(`${w}: tax how is online or left out`);
    if (!/^https:\/\//.test(t.src || '')) err(`${w}: tax needs a source`);
    if (t.note !== undefined) short(`${w} tax note`, t.note, 48);
  };
  if (!rm.checked) err('room: no checked date');
  for (const k of Object.keys(gc.countries)) if (!rm.countries[k]) err(`room: no entry for ${k}`);
  for (const [k, v] of Object.entries(rm.countries)) {
    const w = `room ${k}`;
    if (!gc.countries[k]) err(`${w}: no guide country`);
    for (const x of Object.keys(v))
      if (!['in', 'out', 'id', 'tax', 'n', 'stairs', 'late'].includes(x))
        err(`${w}: unknown key ${x}`);
    for (const h of ['in', 'out'])
      if (v[h] !== undefined && !(Number.isInteger(v[h]) && v[h] >= 6 && v[h] <= 18))
        err(`${w}: ${h} hour`);
    if (v.id !== undefined && v.id !== 'card') err(`${w}: id is card or left out`);
    if (v.tax !== undefined) tax(w, v.tax);
    for (const n of v.n || []) if (!NORMS.includes(n)) err(`${w}: unknown norm ${n}`);
    if (v.stairs !== undefined && v.stairs !== 1) err(`${w}: stairs is 1 or left out`);
    if (v.late !== undefined) short(`${w} late`, v.late, 60);
  }
  for (const [id, v] of Object.entries(rm.cities)) {
    const w = `room ${id}`;
    if (!ids.has(id)) err(`${w}: no city`);
    for (const x of Object.keys(v)) if (!['tax', 'door'].includes(x)) err(`${w}: unknown key ${x}`);
    if (v.tax !== undefined) tax(w, v.tax);
    if (v.door && (!Array.isArray(v.door) || v.door.length > 2)) err(`${w}: up to 2 door lines`);
    for (const d of v.door || []) {
      if (!Array.isArray(d) || d.length !== 3) err(`${w}: door line is [icon, title, sub]`);
      else (short(`${w} door`, d[1], 40), short(`${w} door`, d[2], 56));
    }
  }
}
// With kids (data/kids.json, src/kids.js): every guide country says how easy it is with kids, with
// one short line each on the feel, food and loos; the sights listed are sights of that city.
{
  const kd = await readJson('data/kids.json'),
    gc = await readJson('data/guide.json'),
    meta = await readJson('data/meta.json'),
    ids = new Set(meta.cityOrder);
  if (!kd.checked) err('kids: no checked date');
  for (const k of Object.keys(gc.countries)) if (!kd.countries[k]) err(`kids: no entry for ${k}`);
  for (const [k, v] of Object.entries(kd.countries)) {
    if (![1, 2, 3].includes(v.wel)) err(`kids ${k}: wel 1-3`);
    for (const x of Object.keys(v))
      if (!['wel', 'note', 'eat', 'loo', 'fare'].includes(x)) err(`kids ${k}: unknown key ${x}`);
    for (const x of ['note', 'eat', 'loo', 'fare'])
      if (
        (x !== 'fare' || v[x] !== undefined) &&
        (typeof v[x] !== 'string' || !v[x] || v[x].length > 64)
      )
        err(`kids ${k}: ${x}, one short line`);
  }
  // teens: what 13 to 17 year olds like, where the build's own pick is not good enough.
  for (const [id, list] of [...Object.entries(kd.places), ...Object.entries(kd.teens)]) {
    if (!ids.has(id)) {
      err(`kids: no city ${id}`);
      continue;
    }
    const sees = new Set(
      (await readJson(`data/cities/${id}.json`)).items
        .filter((p) => p.kind === 'see')
        .map((p) => p.id),
    );
    if (list.length > 6) err(`kids ${id}: at most 6 places`);
    for (const pid of list) if (!sees.has(pid)) err(`kids ${id}: ${pid} is no sight there`);
  }
}
// With a baby (data/baby.json, src/baby.js): each line has the page it was read on, and the places are
// the city's own.
{
  const by = await readJson('data/baby.json'),
    gc = await readJson('data/guide.json'),
    meta = await readJson('data/meta.json'),
    ids = new Set(meta.cityOrder);
  if (!by.checked) err('baby: no checked date');
  const lines = (who, v) => {
    for (const k of ['taxi', 'ride'])
      if (v[k] && (v[k].length > 140 || !/^https:/.test(v[k + 'Url'] || '') || !v[k + 'From']))
        err(`baby ${who}: ${k} is one short line with its page`);
  };
  for (const [k, v] of Object.entries(by.countries)) {
    if (!gc.countries[k]) err(`baby: no country ${k}`);
    lines(k, v);
  }
  for (const [id, v] of Object.entries(by.cities)) {
    if (!ids.has(id)) {
      err(`baby: no city ${id}`);
      continue;
    }
    lines(id, v);
    const own = new Set((await readJson(`data/cities/${id}.json`)).items.map((p) => p.id));
    for (const s of v.stops || [])
      if (!s.name || !s.what || !/^https:/.test(s.url || '') || (s.place && !own.has(s.place)))
        err(`baby ${id}: a stop needs a name, what is there and its page`);
    for (const p of [...Object.keys(v.places || {}), ...(v.carrier || [])])
      if (!own.has(p)) err(`baby ${id}: ${p} is no place there`);
    for (const [p, t] of Object.entries(v.places || {}))
      if (t.length > 130) err(`baby ${id}: ${p}, one short line`);
  }
}
// Fair prices (data/fair.json, src/fair.js): every guide country says whether to haggle and how
// taxis charge; normal charges are short, with a known icon.
{
  const fr = await readJson('data/fair.json'),
    gc = await readJson('data/guide.json'),
    meta = await readJson('data/meta.json'),
    ids = new Set(meta.cityOrder),
    taxis = ['meter', 'agree', 'app'],
    icons = new Set(
      (await readFile(path.join(root, 'src/app/00-icons.js'), 'utf8'))
        .match(/^  [a-z]+(?=:)/gm)
        .map((x) => x.trim()),
    );
  if (!fr.checked) err('fair: no checked date');
  for (const k of Object.keys(gc.countries)) if (!fr.countries[k]) err(`fair: no entry for ${k}`);
  const both = (w, v) => {
    if (v.haggle !== undefined && ![0, 1, 2].includes(v.haggle)) err(`${w}: haggle 0-2`);
    if (v.taxi !== undefined && !taxis.includes(v.taxi)) err(`${w}: taxi meter, agree or app`);
  };
  for (const [k, v] of Object.entries(fr.countries)) {
    if (!gc.countries[k]) err(`fair: ${k} is no guide country`);
    if (v.haggle === undefined || !v.taxi) err(`fair ${k}: needs haggle and taxi`);
    both(`fair ${k}`, v);
    for (const x of Object.keys(v))
      if (!['haggle', 'taxi', 'ok', 'sources'].includes(x)) err(`fair ${k}: unknown key ${x}`);
    if (v.ok && (!Array.isArray(v.ok) || v.ok.length > 2)) err(`fair ${k}: ok, two at most`);
    for (const [ico, name, tell] of v.ok || []) {
      if (!icons.has(ico)) err(`fair ${k}: no icon ${ico}`);
      if (!name || name.length > 24) err(`fair ${k}: ok name, 24 letters at most`);
      if (!tell || tell.length > 96) err(`fair ${k}: ok "${name}", 96 letters at most`);
    }
    for (const s of v.sources || [])
      if (!/^https:\/\//.test(s.url) || !s.title) err(`fair ${k}: source`);
  }
  for (const [id, v] of Object.entries(fr.cities)) {
    if (!ids.has(id)) err(`fair: no city ${id}`);
    for (const x of Object.keys(v))
      if (!['haggle', 'taxi'].includes(x)) err(`fair ${id}: unknown key ${x}`);
    both(`fair ${id}`, v);
  }
}
// Local manners (data/manners.json, src/manners.js): every guide country has do and don't
// tiles with a known icon and few words; folds are short steps for a known kind of place.
{
  const mn = await readJson('data/manners.json'),
    gc = await readJson('data/guide.json'),
    meta = await readJson('data/meta.json'),
    ids = new Set(meta.cityOrder),
    kinds = [
      'shrine',
      'temple',
      'mosque',
      'church',
      'gurdwara',
      'wall',
      'onsen',
      'bath',
      'sauna',
      'home',
      'village',
      'marae',
    ],
    wears = ['cover', 'long', 'scarf', 'shoes', 'socks', 'coins', 'towel'],
    icons = new Set(
      (await readFile(path.join(root, 'src/app/00-icons.js'), 'utf8'))
        .match(/^  [a-z]+(?=:)/gm)
        .map((x) => x.trim()),
    );
  if (!mn.checked) err('manners: no checked date');
  for (const k of Object.keys(gc.countries))
    if (!mn.countries[k]) err(`manners: no entry for ${k}`);
  const tiles = (w, v, need) => {
    for (const side of ['do', 'dont']) {
      const xs = v[side];
      if (xs === undefined && !need) continue;
      if (!Array.isArray(xs) || xs.length < (need ? 2 : 1) || xs.length > 4)
        err(`${w}: ${side}, ${need ? 2 : 1} to 4 tiles`);
      for (const [ico, title, tell] of xs || []) {
        if (!icons.has(ico)) err(`${w}: no icon ${ico}`);
        if (!title || title.length > 32) err(`${w}: "${title}", 32 letters at most`);
        if (!tell || tell.length > 56) err(`${w}: "${title}" tell, 56 letters at most`);
      }
    }
  };
  for (const [k, v] of Object.entries(mn.countries)) {
    if (!gc.countries[k]) err(`manners: ${k} is no guide country`);
    for (const x of Object.keys(v))
      if (!['do', 'dont', 'at', 'wear', 'sources'].includes(x))
        err(`manners ${k}: unknown key ${x}`);
    for (const [kind, xs] of Object.entries(v.wear || {})) {
      if (!kinds.includes(kind)) err(`manners ${k}: wear for no kind ${kind}`);
      for (const w of xs) if (!wears.includes(w)) err(`manners ${k}: no wear ${w}`);
    }
    tiles(`manners ${k}`, v, true);
    for (const [kind, steps] of Object.entries(v.at || {})) {
      if (!kinds.includes(kind)) err(`manners ${k}: no fold kind ${kind}`);
      if (!Array.isArray(steps) || steps.length < 2 || steps.length > 5)
        err(`manners ${k} ${kind}: 2 to 5 steps`);
      for (const s of steps || [])
        if (!s || s.length > 56) err(`manners ${k} ${kind}: "${s}" too long`);
    }
    for (const s of v.sources || [])
      if (!/^https:\/\//.test(s.url) || !s.title) err(`manners ${k}: source`);
  }
  for (const [id, v] of Object.entries(mn.cities)) {
    if (!ids.has(id)) err(`manners: no city ${id}`);
    for (const x of Object.keys(v))
      if (!['do', 'dont'].includes(x)) err(`manners ${id}: unknown key ${x}`);
    tiles(`manners ${id}`, v, false);
  }
  // One sight's own lines (dress, shoes, photo rules), each checked against a source or a sign.
  const places = new Set();
  for (const f of await readdir(path.join(root, 'data/cities')))
    for (const it of (await readJson(path.join('data/cities', f))).items) places.add(it.id);
  for (const [id, v] of Object.entries(mn.places || {})) {
    const w = `manners place ${id}`;
    if (!places.has(id)) err(`${w}: no such place`);
    for (const x of Object.keys(v))
      if (!['w', 'k', 'wear', 'src'].includes(x)) err(`${w}: unknown key ${x}`);
    if (v.k && v.k !== 'none' && !kinds.includes(v.k)) err(`${w}: no fold kind ${v.k}`);
    for (const x of v.wear || []) if (!wears.includes(x)) err(`${w}: no wear ${x}`);
    if (v.src && !/^https:\/\//.test(v.src)) err(`${w}: source`);
    if (!Array.isArray(v.w) || v.w.length < 1 || v.w.length > 3) err(`${w}: 1 to 3 lines`);
    for (const [ico, title, tell] of v.w || []) {
      if (!icons.has(ico)) err(`${w}: no icon ${ico}`);
      if (!title || title.length > 32) err(`${w}: "${title}", 32 letters at most`);
      if (!tell || tell.length > 56) err(`${w}: "${title}" tell, 56 letters at most`);
    }
  }
}
// What places, fares and rides cost, in US dollars: far outside these is another country's money, a
// price for a car or a group, or a slipped zero. Real exceptions are named with what they are.
{
  const DEAR = {
      'moshi-mos-kili': 'a week up Kilimanjaro',
      'kigali-kgl-gorillas': 'gorilla permit',
      'kampala-kla-bwindi': 'gorilla permit',
      'bwindi-bwi-gorilla': 'gorilla permit',
      'kruger-kru-private': 'a night in a private reserve',
      'dubai-tresind-studio': 'three-star tasting menu',
    },
    TOP = { see: 760, shop: 300, eat: 850 },
    FARE = { train: 60, bus: 80, metro: 20, tram: 25, cable: 10, ferry: 200, taxi: 250, car: 300 },
    usd = (n, cur) => n * (fx.rates?.[cur] ?? costs.fx[cur] ?? 0),
    rising = (r) => Array.isArray(r) && r.length === 2 && r[0] >= 0 && r[1] >= r[0],
    [arrive, around, moves] = await Promise.all(
      ['arrival', 'around', 'moves'].map((f) => readJson(`data/${f}.json`)),
    );
  for (const id of meta.cityOrder) {
    const c = await readJson(`data/cities/${id}.json`),
      cur = c.currency;
    for (const p of c.items) {
      if (!rising(p.price)) {
        err(`${p.id}: price must be [low, high]`);
        continue;
      }
      const top = usd(p.price[1], cur);
      if (top > TOP[p.kind] && !DEAR[p.id])
        err(`${p.id}: US$${Math.round(top)} each; is that ${cur}, for one person?`);
      if (p.kind === 'eat' && top && top < 0.3)
        err(`${p.id}: ${p.price[1]} ${cur} is under 30 US cents; is that ${cur}?`);
    }
    for (const h of arrive.cities[id]?.hubs || [])
      for (const w of h.ways)
        if (w.cost && (!rising(w.cost) || usd(w.cost[1], cur) > (FARE[w.by] ?? 0)))
          err(`arrival ${id}: ${w.by} to ${w.to} [${w.cost}] ${cur} looks wrong for one ride`);
    const a = around.cities[id];
    if (a?.ride && (!rising(a.ride) || usd(a.ride[1], cur) > 12))
      err(`around ${id}: ride [${a.ride}] ${cur} looks wrong for one ride`);
    if (a?.taxi && (!rising(a.taxi) || usd(a.taxi[1], cur) > 70 || usd(a.taxi[1], cur) < 1))
      err(`around ${id}: taxi [${a.taxi}] ${cur} looks wrong for 15 minutes`);
    if (a?.pass && a.ride && !(a.pass[1] >= a.ride[0] && a.pass[1] <= 20 * a.ride[1]))
      err(`around ${id}: pass ${a.pass[1]} ${cur} does not fit a ride of [${a.ride}]`);
  }
  for (const [key, l] of Object.entries(moves.legs)) {
    if (!l.cost) continue;
    const cur = l.cur || (await readJson(`data/cities/${key.split('|')[0]}.json`)).currency;
    if (
      !rising(l.cost) ||
      usd(l.cost[1], cur) > (l.by === 'flight' ? 700 : 250) ||
      usd(l.cost[1], cur) < 1
    )
      err(`moves ${key}: [${l.cost}] ${cur} looks wrong for one seat`);
  }
}
// Day costs (data/day-costs.json, scripts/day-costs.mjs): each city's dailyBudget must sit near
// what its country's price level predicts, so one city can't read cheaper than it is (Kyoto under
// Bangkok) or carry a hotel or safari inside "a day, each". Fix outliers with the model, or a city
// factor or fee in day-costs.json, then run node scripts/day-costs.mjs --write.
{
  const { model, levels, fx: rates, expectedDay } = await costModel(),
    [lo, hi] = model.tolerance;
  for (const k of Object.keys(levels.manual || {}))
    if (!levels.manual[k].why) err(`price-levels manual ${k}: say why`);
  for (const [id, f] of Object.entries(model.fees))
    if (!(f.usd > 0) || !f.why || !/^https:\/\//.test(f.url || ''))
      err(`day-costs fee ${id}: needs usd, why and url`);
  for (const id of meta.cityOrder) {
    const c = await readJson(`data/cities/${id}.json`),
      d = c.dailyBudget,
      rate = rates[c.currency],
      e = expectedDay(c);
    if (!e) {
      err(`${id}: no price level for ${c.country} (add it to price-levels.json manual)`);
      continue;
    }
    if (!rate || !Array.isArray(d) || d.length !== 2) continue; // reported with the city keys
    const spread = d[1] / d[0],
      ratio = ((d[0] + d[1]) * rate) / (e[0] + e[1]);
    if (!(spread >= 1.2 && spread <= 4))
      err(`${id}: dailyBudget comfortable should be 1.2-4x thrifty (${d.join('-')})`);
    // A night for two is a few times one person's day. Far off means the hotel was typed in local
    // money (Jakarta once read US$600,000 a night): data/costs.json is in US dollars.
    const [night, best] = costs.cities[id]?.hotel || [],
      nights = night / (d[0] * rate);
    if (nights < 0.4 || nights > 6 || best > 3000)
      err(`${id}: hotel [${night}, ${best}] must be US dollars a night, not ${c.currency}`);
    // [good guesthouse, comfortable mid-range], not the grandest place in town: those put a
    // "comfortable" week in Goa at four times its price. Resorts and safari lodges reach furthest.
    if (!(best / night >= 1.3 && best / night <= 4))
      err(`${id}: hotel [${night}, ${best}] should be a guesthouse and a mid-range hotel, 1.3-4x`);
    if (ratio < lo || ratio > hi)
      err(
        `${id}: dailyBudget US$${d.map((n) => Math.round(n * rate)).join('-')} a day looks ${ratio < lo ? 'too low' : 'too high'}; expected about US$${e.map(Math.round).join('-')} (node scripts/day-costs.mjs)`,
      );
  }
}
// Moods and feel (data/moods.json): every city scored, known tags, cities that read apart.
{
  const md = await readJson('data/moods.json'),
    seen = new Map();
  for (const id of meta.cityOrder) {
    const m = md.cities[id];
    if (!m) {
      err(`moods: no entry for ${id}`);
      continue;
    }
    if (
      !Array.isArray(m.mood) ||
      m.mood.length !== 6 ||
      !m.mood.every((v) => [0, 1, 2, 3].includes(v))
    )
      err(`moods ${id}: mood is six scores 0-3`);
    else if (!m.mood.some(Boolean)) err(`moods ${id}: every mood is 0`);
    else if (m.mood[4] >= 2 && m.mood[5] >= 2) err(`moods ${id}: big city and quiet both 2+`);
    if (!Array.isArray(m.feel) || m.feel.length !== 3 || new Set(m.feel).size !== 3)
      err(`moods ${id}: feel is three different tags`);
    for (const t of m.feel || []) if (!md.tags[t]) err(`moods ${id}: unknown tag ${t}`);
    const okMonths = (v) =>
      Array.isArray(v) && v.length && v.every((x) => Number.isInteger(x) && x >= 1 && x <= 12);
    for (const [t, v] of Object.entries(m.season || {}))
      if (!m.feel?.includes(t) || !okMonths(v))
        err(`moods ${id}: season ${t} needs one of its feel tags and months 1-12`);
    for (const k of Object.keys(m))
      if (!['mood', 'feel', 'season'].includes(k)) err(`moods ${id}: unknown key ${k}`);
    const key = [...(m.feel || [])].sort().join(' ');
    seen.set(key, [...(seen.get(key) || []), id]);
  }
  for (const id of Object.keys(md.cities))
    if (!meta.cityOrder.includes(id)) err(`moods: ${id} is no city of ours`);
  for (const [t, v] of Object.entries(md.tags)) {
    if (!v.label || !v.find) err(`moods tag ${t}: needs label and find`);
    if (
      v.months &&
      !(v.months.length && v.months.every((x) => Number.isInteger(x) && x >= 1 && x <= 12))
    )
      err(`moods tag ${t}: months are 1-12`);
    try {
      new RegExp(v.find, 'i');
    } catch {
      err(`moods tag ${t}: find is not a valid pattern`);
    }
  }
  // notPic: places checked by eye whose photo does not show the tag (scripts/feel-pics.mjs).
  const placeIds = new Set();
  for (const id of meta.cityOrder)
    for (const p of (await readJson(`data/cities/${id}.json`)).items) placeIds.add(p.id);
  for (const [t, list] of Object.entries(md.notPic || {})) {
    if (!md.tags[t]) err(`moods notPic: unknown tag ${t}`);
    for (const id of list) if (!placeIds.has(id)) err(`moods notPic ${t}: no place ${id}`);
  }
  for (const [key, ids] of seen)
    if (ids.length > 3)
      err(`moods: ${ids.length} cities share the feel "${key}" (${ids.join(', ')})`);
}
// Money at a glance (data/money.json, src/money.js): a tipping chip for every country.
{
  const money = await readJson('data/money.json'),
    guide = await readJson('data/guide.json');
  for (const k of Object.keys(guide.countries))
    if (!money.countries[k]) err(`money: no entry for ${k}`);
  for (const [k, m] of Object.entries(money.countries)) {
    if (!guide.countries[k]) err(`money: "${k}" is no country of ours`);
    for (const x of Object.keys(m))
      if (!['tip', 'note', 'sources'].includes(x)) err(`money ${k}: unknown key ${x}`);
    const t = m.tip;
    if (!Array.isArray(t) || ![0, 1, 2, 3].includes(t[0]) || !t[1] || t[1].length > 22)
      err(`money ${k}: tip needs [0-3, "short chip"]`);
    if (m.note && (typeof m.note !== 'string' || m.note.length > 320))
      err(`money ${k}: note is one short string`);
    for (const s of m.sources || [])
      if (!s.title || !/^https:\/\//.test(s.url)) err(`money ${k}: bad source`);
  }
}
// Usual weather (data/climate.json, scripts/fetch-climate.mjs, src/pack.js): twelve sane months.
{
  const cl = await readJson('data/climate.json'),
    twelve = (x, lo, hi) =>
      Array.isArray(x) &&
      x.length === 12 &&
      x.every((v) => Number.isInteger(v) && v >= lo && v <= hi);
  if (!/^https:\/\//.test(cl.url || '') || !cl.source) err('climate: needs source and url');
  for (const id of meta.cityOrder) if (!cl.cities[id]) warn(`climate: no usual weather for ${id}`);
  for (const [id, w] of Object.entries(cl.cities)) {
    if (!meta.cityOrder.includes(id)) err(`climate: "${id}" is no city of ours`);
    if (!twelve(w.hi, -40, 50) || !twelve(w.lo, -50, 40))
      err(`climate ${id}: hi/lo need 12 whole °C`);
    else if (w.hi.some((h, i) => h < w.lo[i])) err(`climate ${id}: a high below its low`);
    if (!twelve(w.wet, 0, 31)) err(`climate ${id}: wet needs 12 day counts`);
    if (!twelve(w.mm, 0, 3000)) err(`climate ${id}: mm needs 12 rain totals`);
    if (w.rh && !w.rh.every((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 100)))
      err(`climate ${id}: rh is a percentage`);
  }
  // Rain days come from a rain gauge (scripts/fetch-rain-days.mjs): every city is checked for
  // one, so a new city needs the climate workflow run for it.
  const rs = cl.rainStations || {};
  if (!cl.rain || !/^https:\/\//.test(cl.rain.url || '')) err('climate: rain needs source and url');
  for (const id of Object.keys(cl.cities))
    if (!(id in rs))
      err(`climate ${id}: rain days not checked against a station (run climate.yml)`);
  for (const [id, v] of Object.entries(rs))
    if (
      v !== null &&
      !(Array.isArray(v) && /^[A-Z0-9-]{11}$/.test(v[0]) && v[1] >= 0 && v[1] <= 40)
    )
      err(`climate ${id}: rain station should be [GHCN id, km]`);
}
// Storm and rainy seasons (data/wx.json, src/wx.js): months 1-12, known storm kinds, real
// countries and cities, https links.
{
  const wx = await readJson('data/wx.json'),
    gc = await readJson('data/guide.json'),
    KINDS = ['typhoon', 'hurricane', 'cyclone', 'flash', 'winter'],
    months = (m) =>
      Array.isArray(m) && m.length > 0 && m.every((v) => Number.isInteger(v) && v >= 1 && v <= 12);
  const one = (where, x) => {
    for (const [k, v] of Object.entries(x)) {
      if (v === null) continue;
      if (k === 'storm') {
        if (!KINDS.includes(v.kind)) err(`wx ${where}: storm kind "${v.kind}"`);
        if (!months(v.m)) err(`wx ${where}: storm months`);
        if (!Array.isArray(v.peak) || v.peak.some((m) => !v.m.includes(m)))
          err(`wx ${where}: peak months must sit inside the season`);
      } else if (k === 'wet') {
        if (!v.name || !months(v.m)) err(`wx ${where}: wet needs a name and months`);
      } else if (['warn', 'heat', 'chill', 'sky'].includes(k)) {
        if (!Array.isArray(v) || !v[0] || !/^https:\/\//.test(v[1] || ''))
          err(`wx ${where}: ${k} needs [title, https url]`);
      } else if (k === 'trains' || k === 'hot' || k === 'cold') {
        if (typeof v !== 'string' || v.length > 260) err(`wx ${where}: ${k} is one short line`);
      } else err(`wx ${where}: unknown key ${k}`);
    }
  };
  for (const [n, x] of Object.entries(wx.countries)) {
    if (!gc.countries[n]) err(`wx: "${n}" is no country of ours`);
    one(n, x);
  }
  for (const [id, x] of Object.entries(wx.cities)) {
    if (!meta.cityOrder.includes(id)) err(`wx: "${id}" is no city of ours`);
    one(id, x);
  }
}
// Camper vans in New Zealand (data/van.json, src/van.js): roads between known points, each with its
// source; for every city what is known about a night there, and the page it is from.
{
  const v = await readJson('data/van.json'),
    range = (x) => Array.isArray(x) && x.length === 2 && x[0] >= 0 && x[0] <= x[1],
    points = [...Object.keys(v.stops), 'picton'];
  if (!/^[A-Z][a-z]{2} \d{4}$/.test(v.checked || '')) err('van: checked "Dec 2026"');
  if (v.months.length !== 12 || !v.months.every((m) => range(v.day[m])))
    err('van: twelve months, each with a day price');
  for (const [k, x] of Object.entries({ ...v.oneWay, site: v.site, ferry: v.ferry }))
    if (!range(x)) err(`van ${k}: [low, high]`);
  for (const r of v.roads)
    if (
      ![r[0], r[1]].every((id) => points.includes(id)) ||
      !(r[3] > 0) ||
      !v.sources[r[4]] ||
      !r[5].every(([name, note]) => name && note && note.length <= 48)
    )
      err(`van road ${r[0]} to ${r[1]}: known points, minutes, source, stops [name, short note]`);
  for (const id of v.depots) if (!v.stops[id]) err(`van depot ${id}: no stop`);
  for (const [id, x] of Object.entries(v.stops)) {
    if (!meta.cityOrder.includes(id)) err(`van stop ${id}: no city of ours`);
    if (!x.say || x.say.length > 130 || !(x.short || x.unsure) || !/^https:\/\//.test(x.url || ''))
      err(`van stop ${id}: say, short or unsure, and the council's page`);
  }
}
// Winter roads (data/winter-roads.json, src/winroads.js): every city in a region, every rule with
// the official page it came from.
{
  const w = await readJson('data/winter-roads.json'),
    link = (l) => Array.isArray(l) && l.length === 2 && l[0] && /^https:\/\//.test(l[1]),
    months = (m) =>
      Array.isArray(m) && m.length > 0 && m.every((v) => Number.isInteger(v) && v >= 1 && v <= 12);
  const one = (where, x) => {
    if (x.m && !months(x.m)) err(`winter-roads ${where}: months`);
    for (const k of ['map', 'warn'])
      if (x[k] && !link(x[k])) err(`winter-roads ${where}: ${k} needs [title, https url]`);
    const t = x.tire;
    if (
      t &&
      (typeof t.law !== 'boolean' ||
        !t.say ||
        t.say.length > 70 ||
        !link(t.src) ||
        (t.none && !link(t.none)))
    )
      err(`winter-roads ${where}: tire needs law, a short line and its source`);
    if (x.shut && (!x.shut.say || !link(x.shut.src)))
      err(`winter-roads ${where}: shut needs a line and its source`);
  };
  for (const [n, r] of Object.entries(w.regions)) {
    one(n, r);
    if (!r.m || !r.map || !r.warn || !r.tire) err(`winter-roads ${n}: m, map, warn and tire`);
  }
  one('parks', w.parks);
  for (const [id, x] of Object.entries(w.cities)) {
    if (!meta.cityOrder.includes(id)) err(`winter-roads: "${id}" is no city of ours`);
    if (!w.regions[x.in]) err(`winter-roads ${id}: no region "${x.in}"`);
    one(id, x);
  }
}
// Evenings and winter hours (data/winter.json, src/winter.js): real places, real hours.
{
  const w = await readJson('data/winter.json'),
    known = new Set(
      (await Promise.all(meta.cityOrder.map((id) => readJson(`data/cities/${id}.json`)))).flatMap(
        (c) => c.items.map((i) => i.id),
      ),
    );
  for (const [id, k] of Object.entries(w.night)) {
    if (!known.has(id)) err(`winter: "${id}" is no place of ours`);
    if (k !== 'lights') err(`winter ${id}: unknown kind "${k}"`);
  }
  for (const [id, h] of Object.entries(w.hours)) {
    if (!known.has(id)) err(`winter: "${id}" is no place of ours`);
    if (!/^\d\d:\d\d$/.test(h.open) || !/^\d\d:\d\d$/.test(h.shut) || !(h.open < h.shut))
      err(`winter ${id}: hours`);
    if (!h.m?.every((m) => m >= 1 && m <= 12) || !/^https:/.test(h.src || ''))
      err(`winter ${id}: months and a source`);
  }
}
// Time zones (data/tz.json, scripts/city-tz.mjs, src/jetlag.js): every city and home city has
// one the browser knows.
{
  const z = await readJson('data/tz.json'),
    known = (n) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: n });
        return /\//.test(n);
      } catch {
        return false;
      }
    };
  for (const id of meta.cityOrder)
    if (!z.cities[id]) err(`tz: no time zone for ${id} (node scripts/city-tz.mjs)`);
  for (const [id, n] of Object.entries(z.cities)) {
    if (!meta.cityOrder.includes(id)) err(`tz: "${id}" is no city of ours`);
    if (!known(n)) err(`tz ${id}: "${n}" is no time zone`);
  }
  for (const o of costs.origins)
    if (!known(z.origins[o.id] || '')) err(`tz: no time zone for home city ${o.id}`);
}
// Getting in (data/arrival.json, src/arrive.js): airports and stations, ways in, rough costs.
{
  const ar = await readJson('data/arrival.json'),
    BY = ['train', 'metro', 'tram', 'cable', 'bus', 'taxi', 'car', 'ferry', 'walk'],
    KIND = ['air', 'rail', 'bus', 'port'],
    pair = (x) =>
      Array.isArray(x) &&
      x.length === 2 &&
      x.every((n) => Number.isFinite(n) && n >= 0) &&
      x[0] <= x[1];
  for (const [id, a] of Object.entries(ar.cities)) {
    if (!meta.cityOrder.includes(id)) err(`arrival: "${id}" is no city of ours`);
    for (const x of Object.keys(a))
      if (!['hubs', 'card', 'watch'].includes(x)) err(`arrival ${id}: unknown key ${x}`);
    if (!a.hubs?.length) err(`arrival ${id}: needs hubs`);
    for (const x of ['card', 'watch'])
      if (a[x] && (typeof a[x] !== 'string' || a[x].length > 220))
        err(`arrival ${id}: ${x} is one short string`);
    for (const h of a.hubs || []) {
      if (!h.name || !KIND.includes(h.kind)) err(`arrival ${id}: hub needs name + kind`);
      if (h.code && !/^[A-Z]{3}$/.test(h.code)) err(`arrival ${id}: bad code ${h.code}`);
      if ('rough' in h && h.rough !== true)
        err(`arrival ${id} ${h.name}: rough is true or left out`);
      if (!/^https:\/\//.test(h.url || '')) err(`arrival ${id} ${h.name}: needs a source url`);
      if (!h.ways?.length) err(`arrival ${id} ${h.name}: no ways`);
      if ((h.ways || []).filter((w) => w.easy).length > 1)
        err(`arrival ${id} ${h.name}: one easy way at most`);
      for (const w of h.ways || []) {
        if (!BY.includes(w.by) || !w.to) err(`arrival ${id} ${h.name}: way needs by + to`);
        if (!pair(w.min) || w.min[1] > 600) err(`arrival ${id} ${h.name} ${w.to}: min [a,b]`);
        if (w.cost && !pair(w.cost)) err(`arrival ${id} ${h.name} ${w.to}: cost [a,b]`);
        for (const x of Object.keys(w))
          if (!['by', 'to', 'line', 'min', 'cost', 'easy', 'note', 'then'].includes(x))
            err(`arrival ${id}: way key ${x}`);
      }
    }
  }
}
// Ski weeks (data/ski.json, src/ski.js): towns and places are ours, dates run on, prices are ranges.
{
  const s = await readJson('data/ski.json'),
    towns = await Promise.all(
      Object.keys(s.cities)
        .filter((id) => meta.cityOrder.includes(id))
        .map((id) => readJson(`data/cities/${id}.json`)),
    ),
    ids = new Set(towns.flatMap((c) => c.items.map((p) => p.id))),
    day = /^\d{4}-\d\d-\d\d$/,
    clock = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!day.test(s.checked || '')) err('ski: no checked date');
  for (const [id, x] of Object.entries(s.cities)) {
    const w = `ski ${id}`,
      cur = towns.find((c) => c.id === id)?.currency;
    if (!cur) err(`${w}: no city of ours`);
    for (const p of [x.place, ...(x.off || []), ...(x.easy || []), ...(x.eve || [])])
      if (!ids.has(p) || !p.startsWith(id)) err(`${w}: no place ${p} there`);
    if (!x.months?.length || x.months.some((m) => !(m >= 1 && m <= 12))) err(`${w}: months`);
    if (x.season && !(x.season.every((d) => day.test(d)) && x.season[0] < x.season[1]))
      err(`${w}: season is a first and a last day`);
    for (const [name, rows] of [
      ['hours', x.hours],
      ['lesson hours', x.lesson?.hours],
    ])
      (rows || []).forEach(([from, ...at], i) => {
        if (!day.test(from) || (i && rows[i - 1][0] >= from) || at.some((t) => t && !clock.test(t)))
          err(`${w}: ${name} row ${i + 1}`);
      });
    for (const [from, to, until, , wd] of x.night || [])
      if (
        !(day.test(from) && day.test(to) && from <= to && clock.test(until)) ||
        !(!wd || (wd.length && wd.every((n) => n >= 0 && n <= 6)))
      )
        err(`${w}: night is [from, to, until, where, weekdays]`);
    for (const k of ['pass', 'rent', 'lesson']) {
      const c = x[k]?.cost;
      if (c && !(c[0] > 0 && c[1] >= c[0])) err(`${w}: ${k} cost [lo, hi]`);
      // A price nobody can look up is not one.
      if (c && !/^https:/.test(x[k].url || '')) err(`${w}: ${k} has no page`);
      if (c && x[k].sure === undefined) err(`${w}: ${k} says whether it is sure`);
    }
  }
  for (const [id, months] of Object.entries(s.months))
    if (!ids.has(id) || !months.every((m) => m >= 1 && m <= 12)) err(`ski: months of ${id}`);
  for (const id of s.asked) if (!ids.has(id)) err(`ski: no place ${id}`);
}
// Cruise ports (data/ports.json, src/cruise.js): the cities are ours, minutes are a range somebody
// published on the page linked, and the week shown as an example is a real one.
{
  const s = await readJson('data/ports.json'),
    clock = /^(([01]\d|2[0-3]):[0-5]\d)?$/;
  if (!/^\d{4}-\d\d-\d\d$/.test(s.checked || '')) err('ports: no checked date');
  for (const [id, p] of Object.entries(s.ports)) {
    const w = `port ${id}`;
    if (!/^[a-z-]{2,30}$/.test(id) || !p.name || !p.country || !p.q) err(`${w}: name, country, q`);
    if (!['dock', 'tender', 'either'].includes(p.how)) err(`${w}: how the ship stops`);
    if (!/^https:/.test(p.url || '')) err(`${w}: no page`);
    if (p.fee && !s.fees[p.fee]) err(`${w}: no fee ${p.fee}`);
    if (!Object.keys(p.go).length && !p.like && !p.advice)
      err(`${w}: go, like for its country, or advice for one we don't have`);
    if (p.advice && !/^https:\/\/travel\.gc\.ca\/destinations\/[a-z-]+$/.test(p.advice))
      err(`${w}: its country's page`);
    for (const c of [...Object.keys(p.go), ...(p.like ? [p.like] : [])])
      if (!meta.cityOrder.includes(c)) err(`${w}: no city ${c}`);
    for (const [c, x] of [...Object.entries(p.go), ...(p.town ? [['town', p.town]] : [])])
      if (!x.say || (x.min && !(x.min.length === 2 && x.min[0] > 0 && x.min[1] >= x.min[0])))
        err(`${w}: the way to ${c}`);
      // A cruise that starts or ends here: the coach that day, its minutes and its price.
      else
        for (const r of [x.on, x.off])
          if (r && !(r.say && r.min > 0 && r.usd > 0 && /^https:/.test(r.url || '')))
            err(`${w}: the coach to or from ${c}`);
  }
  for (const [id, v] of Object.entries(s.views))
    if (s.ports[id] || !v.name || !v.say || !/^https:/.test(v.url || '')) err(`ports: view ${id}`);
  for (const w of s.weeks)
    for (const [p, at, to] of w.days)
      if ((p && !s.ports[p] && !s.views[p]) || !clock.test(at || '') || !clock.test(to || ''))
        err(`ports: ${w.ship}’s ${p || 'sea day'}`);
}
// Theme parks (data/parks.json, src/parks.js): places are ours, the hours run on, links are https.
{
  const k = await readJson('data/parks.json');
  for (const [id, x] of Object.entries(k.places)) {
    const w = `parks ${id}`,
      p = (await readJson(`data/cities/${x.city}.json`)).items.find((i) => i.id === id);
    if (!p) err(`${w}: no such place in ${x.city}`);
    else if (String(p.price) !== String(x.cost)) err(`${w}: its price in the city's file differs`);
    if (!(x.early > 0 && x.open - x.early > 300 && x.open < 660 && x.close > 1020))
      err(`${w}: hours in minutes`);
    if (!(x.cost?.[0] > 0 && x.cost[1] >= x.cost[0])) err(`${w}: cost [low, high]`);
    if (!['fair', 'sea', 'coaster'].includes(x.look)) err(`${w}: look`);
    for (const f of ['how', 'app', 'first', 'rest', 'eve', 'meet']) if (!x[f]) err(`${w}: ${f}`);
    for (const u of [x.tickets, x.skip.url, x.move, x.via, x.home?.url, x.timed?.url, x.book?.url])
      if (u && !/^https:/.test(u)) err(`${w}: link ${u}`);
    if (x.home?.last && !(/^\d\d:\d\d$/.test(x.home.last) && x.home.asof && x.home.url))
      err(`${w}: a last train needs its month and a link`);
    for (const [t, a, b] of x.shut || []) if (!t || !(a <= b) || !x.via) err(`${w}: shut ${t}`);
  }
}
// Safari parks (data/safari.json, src/safari.js): cities and places are ours, months are months.
{
  const s = await readJson('data/safari.json'),
    fees = (await readJson('data/day-costs.json')).fees,
    ids = new Set();
  for (const f of await readdir(path.join(root, 'data/cities')))
    for (const it of (await readJson(path.join('data/cities', f))).items) ids.add(it.id);
  for (const [id, x] of Object.entries(s.cities)) {
    if (!meta.cityOrder.includes(id)) err(`safari: "${id}" is no city of ours`);
    if (!(x.jeep?.[0] > 0 && x.jeep[1] >= x.jeep[0])) err(`safari ${id}: jeep [lo, hi] US$ a day`);
    if (!/^https:/.test(x.src || '')) err(`safari ${id}: src`);
    if (x.fee) {
      const mean = x.fee.reduce((a, b) => a + b, 0) / 12;
      if (x.fee.length !== 12 || Math.abs(mean - fees[id]?.usd) > 1)
        err(`safari ${id}: 12 fees whose average is the one in day-costs.json`);
    }
  }
  for (const [id, m] of Object.entries(s.months))
    if (!ids.has(id) || !m.length || !m.every((n) => n >= 1 && n <= 12))
      err(`safari: months of ${id}`);
  for (const id of s.treats) if (!ids.has(id)) err(`safari: no place ${id}`);
}
// Travel days (data/moves.json, src/moveday.js): moves between two cities, country kits.
{
  const mv = await readJson('data/moves.json'),
    BY = ['shinkansen', 'train', 'bus', 'ferry', 'flight'],
    SEAT = ['book', 'both', 'free'],
    OPENS = ['ex', 'month', 'bus'],
    KEYS = [
      'by',
      'line',
      'at',
      'min',
      'cost',
      'cur',
      'seat',
      'opens',
      'gate',
      'big',
      'view',
      'tip',
      'rule',
      'url',
      'ride',
      'kg',
      'rough',
      'sail',
      'season',
      // A car ferry; and one only taken in a camper van (src/van.js).
      'cars',
      'van',
    ],
    day = (x) => /^\d{4}-\d\d-\d\d$/.test(x || ''),
    pair = (x) =>
      Array.isArray(x) &&
      x.length === 2 &&
      x.every((n) => Number.isFinite(n) && n > 0) &&
      x[0] <= x[1];
  if (!/^[A-Z][a-z]{2} \d{4}$/.test(mv.checked || '')) err('moves: checked "Dec 2026"');
  for (const [key, l] of Object.entries(mv.legs)) {
    const ids = key.split('|');
    if (ids.length !== 2 || ids[0] >= ids[1]) err(`moves: key "${key}" is "a|b" in name order`);
    for (const id of ids)
      if (!meta.cityOrder.includes(id)) err(`moves: "${id}" is no city of ours`);
    for (const x of Object.keys(l)) if (!KEYS.includes(x)) err(`moves ${key}: unknown key ${x}`);
    if (!BY.includes(l.by) || !l.line || l.line.length > 40) err(`moves ${key}: by + short line`);
    if (!ids.every((id) => l.at?.[id])) err(`moves ${key}: a station at each end`);
    if (!pair(l.min) || l.min[1] > 900) err(`moves ${key}: min [a,b]`);
    if (l.cost && !pair(l.cost)) err(`moves ${key}: cost [a,b]`);
    if (!SEAT.includes(l.seat)) err(`moves ${key}: seat book|both|free`);
    const o = l.opens;
    if (
      o &&
      !OPENS.includes(o) &&
      !(typeof o === 'object' && (o.text?.length <= 40 || (o.months >= 1 && o.months <= 13)))
    )
      err(`moves ${key}: opens ex|month|bus|{months, about?, at?}|{text}`);
    if (l.cur && !/^[A-Z]{3}$/.test(l.cur)) err(`moves ${key}: cur is a currency code`);
    // Minutes to be there before, one number or one for each end; `ride` is the way there.
    for (const [what, x] of Object.entries({ gate: l.gate, ride: l.ride }))
      if (
        x != null &&
        !(typeof x === 'object' ? ids.map((id) => x[id]) : [x]).every(
          (n) => n >= 10 && n <= (l.cars ? 300 : 120),
        )
      )
        err(`moves ${key}: ${what} minutes, 10 to 120, for both ends`);
    if (l.kg != null && !(l.kg >= 10 && l.kg <= 30 && l.rule)) err(`moves ${key}: kg with a rule`);
    if (l.seat !== 'free' && !l.opens && l.by !== 'ferry') err(`moves ${key}: when do seats open?`);
    for (const id of Object.keys(l.view || {}))
      if (!ids.includes(id) || !/^[^:]{2,24}: .{2,60}$/.test(l.view[id]))
        err(`moves ${key}: view {toId: "Seat E: words"}`);
    if (l.tip && (typeof l.tip !== 'string' || l.tip.length > 120)) err(`moves ${key}: short tip`);
    if (l.rule && (typeof l.rule !== 'string' || l.rule.length > 120))
      err(`moves ${key}: short rule`);
    // One source, or the timetable of each way.
    if (
      !(typeof l.url === 'object' ? ids.map((id) => l.url[id]) : [l.url]).every((u) =>
        /^https:\/\//.test(u || ''),
      )
    )
      err(`moves ${key}: needs a source url`);
    // Published sailings from each end: [time, minutes, company, first day, last day, weekdays?].
    for (const [id, list] of Object.entries(l.sail || {}))
      if (
        !ids.includes(id) ||
        !list.length ||
        !list.every(
          ([t, min, co, from, to, wd]) =>
            /^[0-2]\d:[0-5]\d$/.test(t) &&
            min >= l.min[0] &&
            min <= l.min[1] &&
            co &&
            day(from) &&
            day(to) &&
            from <= to &&
            (!wd || (wd.length && wd.every((n) => Number.isInteger(n) && n >= 0 && n <= 6))),
        )
      )
        err(`moves ${key}: sail {fromId: [["07:00", minutes, company, first, last, [0-6]?]]}`);
    if (l.season && !(l.season.length === 2 && l.season.every((x) => day(`2027-${x}`))))
      err(`moves ${key}: season ["MM-DD", "MM-DD"], the only months it goes`);
  }
  // By night: the same, with `go` for each city it leaves from in the evening.
  for (const [key, l] of Object.entries(mv.nights)) {
    const ids = key.split('|');
    if (ids.length !== 2 || ids[0] >= ids[1] || !ids.every((id) => meta.cityOrder.includes(id)))
      err(`moves night "${key}": "a|b" in name order, both ours`);
    for (const x of Object.keys(l))
      if (x === 'min' || ![...KEYS, 'go', 'days', 'off', 'rough'].includes(x))
        err(`moves night ${key}: unknown key ${x}`);
    if (!BY.includes(l.by) || !/^Night /.test(l.line) || l.line.length > 40)
      err(`moves night ${key}: by + a line that starts "Night"`);
    if (!ids.every((id) => l.at?.[id])) err(`moves night ${key}: a station at each end`);
    if (!Object.keys(l.go || {}).length) err(`moves night ${key}: go {from: ["18:40", minutes]}`);
    for (const [from, [dep, min] = []] of Object.entries(l.go || {}))
      if (
        !ids.includes(from) ||
        !/^(1[7-9]|2[0-3]):[0-5]\d$/.test(dep) ||
        !(min >= 360 && min <= 1140)
      )
        err(`moves night ${key}: ${from} leaves 5 pm to midnight, six to nineteen hours`);
    for (const [from, d] of Object.entries(l.days || {}))
      if (!l.go[from] || !d.length || d.some((n) => !(Number.isInteger(n) && n >= 0 && n <= 6)))
        err(`moves night ${key}: days {from: [0-6, 0 is Sunday]}`);
    for (const o of l.off || [])
      if (o.length !== 2 || o.some((x) => !/^\d{4}-\d\d-\d\d$/.test(x)) || o[0] > o[1])
        err(`moves night ${key}: off [first evening, last evening]`);
    if ('rough' in l && l.rough !== true) err(`moves night ${key}: rough is true or left out`);
    if (l.cost && !pair(l.cost)) err(`moves night ${key}: cost [a,b]`);
    if (l.seat !== 'book' || !l.opens)
      err(`moves night ${key}: a bed is booked; when does it open?`);
    if (l.tip && l.tip.length > 120) err(`moves night ${key}: short tip`);
    if (!/^https:\/\//.test(l.url || '')) err(`moves night ${key}: needs a source url`);
  }
  for (const [id, k] of Object.entries((await readJson('data/costs.json')).cities))
    if (k.isle && !['boat', 'both', 'air'].includes(k.isle)) err(`${id}: isle boat|both|air`);
  for (const [n, k] of Object.entries(mv.kits)) {
    if (!(k.out > 0 && k.out < 14 && k.in > 10 && k.in < 20)) err(`moves kit ${n}: out/in hours`);
    if (!k.keep) err(`moves kit ${n}: keep words`);
    if (k.locker && !pair(k.locker)) err(`moves kit ${n}: locker [a,b]`);
    if (
      k.send &&
      (!k.send.name || !pair(k.send.cost) || !k.send.how || !/^https:/.test(k.send.url))
    )
      err(`moves kit ${n}: send {name, cost, how, url}`);
  }
  for (const [id, d] of Object.entries(mv.cities)) {
    if (!meta.cityOrder.includes(id)) err(`moves: "${id}" is no city of ours`);
    if (d.drop !== undefined && (!d.drop || d.drop.length > 120 || !/^https:/.test(d.url || '')))
      err(`moves ${id}: drop words + url`);
    for (const x of Object.keys(d))
      if (!['drop', 'url', 'big'].includes(x)) err(`moves ${id}: unknown key ${x}`);
    // Big stations: [[station, one tip]], shown on Getting around and travel days.
    for (const b of d.big || [])
      if (!Array.isArray(b) || !b[0] || !b[1] || b[0].length > 32 || b[1].length > 96)
        err(`moves ${id}: big [[station, short tip]]`);
    if (!d.drop && !d.big?.length) err(`moves ${id}: nothing to say`);
  }
}
// Getting around (data/around.json, src/around.js): ways to pay, apps, rough fares, last ride.
{
  const mv = await readJson('data/around.json'),
    PAY = ['ic', 'phone', 'tap', 'cash', 'app', 'pass', 'no'],
    ROLE = ['map', 'taxi'],
    KEYS = ['pay', 'apps', 'ride', 'taxi', 'last', 'pass', 'tip', 'url', 'src', 'rough'],
    pair = (x) =>
      Array.isArray(x) &&
      x.length === 2 &&
      x.every((n) => Number.isFinite(n) && n > 0) &&
      x[0] <= x[1];
  for (const [id, a] of Object.entries(mv.cities)) {
    if (!meta.cityOrder.includes(id)) err(`around: "${id}" is no city of ours`);
    for (const x of Object.keys(a)) if (!KEYS.includes(x)) err(`around ${id}: unknown key ${x}`);
    if (!a.pay?.length || a.pay.length > 4) err(`around ${id}: 1-4 ways to pay`);
    for (const p of a.pay || [])
      if (!PAY.includes(p[0]) || typeof p[1] !== 'string' || p[1].length > 44)
        err(`around ${id}: pay [kind, short words]`);
    if (!a.apps?.length) err(`around ${id}: needs apps`);
    for (const p of a.apps || [])
      if (!ROLE.includes(p[1]) || !p[0]) err(`around ${id}: app [name, map|taxi]`);
    for (const x of ['ride', 'taxi']) if (a[x] && !pair(a[x])) err(`around ${id}: ${x} [a,b]`);
    if (a.pass && (typeof a.pass[0] !== 'string' || !(a.pass[1] > 0)))
      err(`around ${id}: pass [name, cost]`);
    if (a.last && (typeof a.last !== 'string' || a.last.length > 44))
      err(`around ${id}: last is a short string`);
    if (a.tip && (typeof a.tip !== 'string' || a.tip.length > 160))
      err(`around ${id}: tip is one short line`);
    for (const x of ['url', 'src'])
      if ((x === 'url' || a[x]) && !/^https:\/\//.test(a[x] || ''))
        err(`around ${id}: ${x} needs https`);
  }
}
// Where to stay (data/stay.json, src/wherestay.js): 2-4 areas per city, each pictured by one of
// the city's own places near it, with tags and meters the card knows.
{
  const stay = await readJson('data/stay.json'),
    TAGS = [
      'first',
      'food',
      'night',
      'quiet',
      'budget',
      'family',
      'shop',
      'luxe',
      'nature',
      'beach',
      'hub',
      'old',
      'solo',
    ],
    KEYS = [
      'name',
      'local',
      'lat',
      'lon',
      'r',
      'photo',
      'for',
      'walk',
      'trains',
      'price',
      'night',
      'note',
    ];
  if (!stay.checked) err('stay: no checked date');
  for (const [id, s] of Object.entries(stay.cities)) {
    if (!meta.cityOrder.includes(id)) {
      err(`stay: "${id}" is no city of ours`);
      continue;
    }
    const c = await readJson(`data/cities/${id}.json`);
    if (!Array.isArray(s.areas) || s.areas.length < 2 || s.areas.length > 4)
      err(`stay ${id}: needs 2 to 4 areas`);
    if (!s.sources?.length || s.sources.some((x) => !x.title || !/^https:\/\//.test(x.url)))
      err(`stay ${id}: needs sources`);
    const photosUsed = new Set();
    for (const a of s.areas || []) {
      const w = `stay ${id} ${a.name}`;
      for (const k of Object.keys(a)) if (!KEYS.includes(k)) err(`${w}: unknown key ${k}`);
      if (!a.name || !a.note || a.note.length > 60)
        err(`${w}: needs a name and a note of 60 or fewer`);
      if (!Number.isFinite(a.lat) || !Number.isFinite(a.lon)) err(`${w}: bad position`);
      else if (km(a, c) > 60) err(`${w}: ${Math.round(km(a, c))} km from the city`);
      if (!(a.r >= 200 && a.r <= 4000)) err(`${w}: radius 200-4000 m`);
      if (
        !Array.isArray(a.for) ||
        !a.for.length ||
        a.for.filter((t) => t !== 'solo').length > 3 ||
        a.for.some((t) => !TAGS.includes(t))
      )
        err(`${w}: 1-3 known tags (plus solo)`);
      for (const k of ['walk', 'trains', 'price', 'night'])
        if (![1, 2, 3].includes(a[k])) err(`${w}: ${k} is 1-3`);
      const p = c.items.find((i) => i.id === a.photo);
      if (!p) err(`${w}: photo ${a.photo} is not one of the city's places`);
      else if (km(a, p) > 3) err(`${w}: photo place is ${km(a, p).toFixed(1)} km away`);
      if (photosUsed.has(a.photo)) err(`${w}: photo used twice`);
      photosUsed.add(a.photo);
    }
    // On your own (src/solo.js) shows the one area that is easy alone.
    if ((s.areas || []).filter((a) => a.for?.includes('solo')).length !== 1)
      err(`stay ${id}: needs exactly one area tagged solo`);
  }
}
// Indoor/outdoor and time of day (data/roof.json, src/nownear.js): known places, known words.
{
  const roof = await readJson('data/roof.json'),
    ids = new Set();
  for (const id of meta.cityOrder)
    for (const p of (await readJson(`data/cities/${id}.json`)).items) ids.add(p.id);
  if (!roof.checked) err('roof: no checked date');
  // Every place needs one: the Raining toggle, the In rain tile and the time hints read it.
  const missing = [...ids].filter((id) => !roof.places[id]);
  if (missing.length)
    err(
      `roof: ${missing.length} places have no entry in data/roof.json (add [in|out|mix, "am mid pm eve"]): ${missing.slice(0, 10).join(', ')}`,
    );
  for (const [id, v] of Object.entries(roof.places)) {
    if (!ids.has(id)) err(`roof: "${id}" is no place of ours`);
    if (!Array.isArray(v) || !['in', 'out', 'mix'].includes(v[0]))
      err(`roof ${id}: first is in, out or mix`);
    const parts = String(v?.[1] || '').split(' ');
    if (!parts.length || parts.some((x) => !['am', 'mid', 'pm', 'eve'].includes(x)))
      err(`roof ${id}: parts of the day are am mid pm eve`);
  }
}
// Crowds and queues (data/crowd.json, src/crowd.js): known places, known words, a calmer place
// in the same city.
{
  const crowd = await readJson('data/crowd.json'),
    cityOf = new Map();
  for (const id of meta.cityOrder)
    for (const p of (await readJson(`data/cities/${id}.json`)).items) cityOf.set(p.id, id);
  if (!crowd.checked) err('crowd: no checked date');
  const CALM = ['early', 'open', 'mid', 'pm', 'late', 'eve'];
  for (const [id, v] of Object.entries(crowd.places)) {
    const w = `crowd ${id}`;
    if (!cityOf.has(id)) err(`${w}: no place of ours`);
    if (![1, 2, 3].includes(v.busy)) err(`${w}: busy is 1, 2 or 3`);
    if (!CALM.includes(v.calm)) err(`${w}: calm is one of ${CALM.join(' ')}`);
    if (
      v.shut &&
      (!Array.isArray(v.shut) ||
        !v.shut.length ||
        v.shut.some((d) => !Number.isInteger(d) || d < 0 || d > 6))
    )
      err(`${w}: shut is weekdays 0 (Sunday) to 6`);
    if (v.alt && (v.alt === id || cityOf.get(v.alt) !== cityOf.get(id)))
      err(`${w}: alt must be another place in the same city`);
    if ('wd' in v && v.wd !== false) err(`${w}: wd is only ever false`);
    const extra = Object.keys(v).filter((k) => !['busy', 'calm', 'shut', 'alt', 'wd'].includes(k));
    if (extra.length) err(`${w}: unknown ${extra.join(', ')}`);
  }
}
// At the border (data/entry.json, src/entry.js): every guide country has an entry, its kind is
// known, links go to https sites, chips are short and use icons the app draws.
{
  const en = await readJson('data/entry.json'),
    gc = await readJson('data/guide.json'),
    icons = new Set(
      [
        ...(await readFile(path.join(root, 'src/app/00-icons.js'), 'utf8')).matchAll(
          /^  (\w+): \{/gm,
        ),
      ].map((m) => m[1]),
    );
  if (!en.checked) err('entry: no checked date');
  for (const k of Object.keys(gc.countries)) if (!en.countries[k]) err(`entry: no entry for ${k}`);
  const KEYS = [
    'need',
    'name',
    'url',
    'days',
    'per',
    'zone',
    'pp',
    'pages',
    'soon',
    'note',
    'form',
    'bring',
    'carry',
    'yf',
    'yfRisk',
    'back',
    'cover',
    'wait',
    'waitIs',
    'work',
    'yfFrom',
    'onward',
    'stamp',
    'ext',
    'land',
    'src',
  ];
  const https = (u) => typeof u === 'string' && /^https:\/\/[^\s]+$/.test(u);
  for (const [k, v] of Object.entries(en.countries)) {
    const w = `entry ${k}`;
    if (!gc.countries[k]) err(`${w}: no such country in the guide`);
    if (!['free', 'eta', 'evisa', 'arrival', 'visa', 'home'].includes(v.need)) err(`${w}: need`);
    if (['eta', 'evisa'].includes(v.need) && !https(v.url))
      err(`${w}: online permits need the official url`);
    if (v.url && !https(v.url)) err(`${w}: url`);
    if (!https(v.src)) err(`${w}: src`);
    if (
      !Array.isArray(v.pp) ||
      !(v.pp[0] === 0 || (v.pp[0] > 0 && v.pp[0] <= 6 && ['in', 'out'].includes(v.pp[1])))
    )
      err(`${w}: pp is [0] or [months, 'in'|'out']`);
    if (v.days && (!Number.isInteger(v.days) || v.days < 1 || v.days > 365)) err(`${w}: days`);
    if (v.zone && (v.zone !== 'Schengen' || v.per !== 180 || v.days !== 90))
      err(`${w}: zone is Schengen with 90 days in 180`);
    if (v.soon && !['ETIAS'].includes(v.soon))
      err(`${w}: soon must be a permit src/entry.js knows`);
    if (v.wait !== undefined && !(Number.isInteger(v.wait) && v.wait > 0 && v.wait < 60))
      err(`${w}: wait is whole days`);
    if (v.waitIs !== undefined && (v.waitIs !== 'min' || !v.wait))
      err(`${w}: waitIs is 'min', with a wait`);
    if (v.note && v.note.length > 90) err(`${w}: note, one short line`);
    if (
      v.work &&
      (!['free', 'visa'].includes(v.work.need) ||
        (v.work.note || '').length > 90 ||
        (v.work.url && !https(v.work.url)))
    )
      err(`${w}: work is {need: free|visa, days?, note?, url?}`);
    for (const f of [].concat(v.form || []))
      if (!f.name || !https(f.url) || !f.when || f.when.length > 40)
        err(`${w}: form needs name, https url and a short when`);
    if (v.yf !== undefined && !['all', 'ask', 'from'].includes(v.yf))
      for (const r of Array.isArray(v.yf) ? v.yf : [''])
        if (!en.countries[r]?.yfRisk) err(`${w}: yf all|ask|from or a list of yfRisk countries`);
    if (v.yfRisk !== undefined && v.yfRisk !== true) err(`${w}: yfRisk true or left out`);
    // Where an 'ask' becomes a must: after these countries, or after any with yellow fever.
    if (
      v.yfFrom !== undefined &&
      (v.yf !== 'ask' ||
        !(
          v.yfFrom === 'risk' ||
          (Array.isArray(v.yfFrom) && v.yfFrom.every((r) => en.countries[r]?.yfRisk))
        ))
    )
      err(`${w}: yfFrom is 'risk' or a list of yfRisk countries, beside yf 'ask'`);
    // On a long way round (src/longtrip.js): a ticket out, a stamp by land, staying longer, a rule
    // for coming in by land.
    for (const x of ['onward', 'stamp'])
      if (v[x] !== undefined && v[x] !== true) err(`${w}: ${x} true or left out`);
    if (v.ext !== undefined && (!v.days || v.ext.length > 110))
      err(`${w}: ext, one short line beside days`);
    if (
      v.land &&
      (!v.land.title ||
        !v.land.text ||
        !v.land.from?.length ||
        !v.land.from.every((r) => en.countries[r]))
    )
      err(`${w}: land needs from (countries), title and text`);
    if (
      v.back &&
      (!v.back.title ||
        !v.back.text ||
        !(v.back.days > 0) ||
        !/^\d{4}-\d\d-\d\d$/.test(v.back.until) ||
        !https(v.back.url))
    )
      err(`${w}: back needs title, text, days, until and an https url`);
    // An insurance the country itself sells: which site, by the first city you land in.
    if (
      v.cover &&
      (!v.cover.name ||
        !(v.cover.usd > 0) ||
        !(v.cover.days > 0) ||
        !v.cover.why ||
        !https(v.cover.src) ||
        !https(v.cover.at?.['']) ||
        !Object.entries(v.cover.at).every(
          ([id, u]) => https(u) && (!id || meta.cityOrder.includes(id)),
        ))
    )
      err(`${w}: cover needs name, usd, days, why, src and at {'': url, city: url}`);
    for (const b of v.bring || [])
      if (!Array.isArray(b) || !icons.has(b[0]) || !b[1] || b[1].length > 22)
        err(`${w}: bring chips are [icon, ≤22 chars]`);
    if (v.carry !== undefined && !['orig', 'id', 'copy'].includes(v.carry))
      err(`${w}: carry orig|id|copy`);
    const extra = Object.keys(v).filter((x) => !KEYS.includes(x));
    if (extra.length) err(`${w}: unknown ${extra.join(', ')}`);
  }
}
// Going home (data/leave.json, src/leave.js): countries are guide countries, the refund kind is
// one src/leave.js draws, a minimum has its currency, notes stay one short line.
{
  const lv = await readJson('data/leave.json'),
    gc = await readJson('data/guide.json');
  if (!lv.checked) err('leave: no checked date');
  for (const [k, v] of Object.entries(lv.countries)) {
    const w = `leave ${k}`,
      t = v.tax;
    if (!gc.countries[k]) err(`${w}: no such country in the guide`);
    if (!t || !['stamp', 'japan', 'after', 'desk', 'none'].includes(t.how)) err(`${w}: tax.how`);
    if (t?.how !== 'none' && !/^https:\/\/\S+$/.test(t?.src || '')) err(`${w}: tax.src`);
    if (t && 'min' in t && (!(t.min >= 0) || !/^[A-Z]{3}$/.test(t.cur || '')))
      err(`${w}: min needs a number and a currency code`);
    if (t?.note && t.note.length > 120) err(`${w}: note, one short line`);
    if (v.bags && v.bags.length > 120) err(`${w}: bags, one short line`);
    const extra = Object.keys(t || {}).filter(
      (x) => !['how', 'min', 'cur', 'over', 'eu', 'note', 'src'].includes(x),
    );
    if (extra.length) err(`${w}: unknown ${extra.join(', ')}`);
  }
}
// Phone and power (data/connect.json, src/connect.js): every guide country has an entry with a
// wifi level 1-3; names and notes stay short; sources are https.
{
  const cn = await readJson('data/connect.json'),
    gc = await readJson('data/guide.json');
  if (!cn.checked) err('connect: no checked date');
  for (const k of Object.keys(gc.countries))
    if (!cn.countries[k]) err(`connect: no entry for ${k}`);
  const KEYS = ['wifi', 'eu', 'chat', 'map', 'pay', 'calls', 'block', 'sim', 'plug', 'fly', 'src'];
  for (const [k, v] of Object.entries(cn.countries)) {
    const w = `connect ${k}`;
    if (!gc.countries[k]) err(`${w}: no such country in the guide`);
    if (![1, 2, 3].includes(v.wifi)) err(`${w}: wifi is 1, 2 or 3`);
    if ('eu' in v && v.eu !== true) err(`${w}: eu is only ever true`);
    if (v.calls && !['blocked', 'patchy'].includes(v.calls)) err(`${w}: calls`);
    for (const f of ['chat', 'map', 'pay'])
      if (v[f] && v[f].length > 24) err(`${w}: ${f} too long`);
    for (const f of ['sim', 'plug', 'fly'])
      if (v[f] && v[f].length > 70) err(`${w}: ${f}, one short line`);
    if (v.block && v.block.length > 140) err(`${w}: block, two short lines at most`);
    for (const u of v.src || []) if (!/^https:\/\/\S+$/.test(u)) err(`${w}: src`);
    const extra = Object.keys(v).filter((x) => !KEYS.includes(x));
    if (extra.length) err(`${w}: unknown ${extra.join(', ')}`);
  }
}
// Published travel times to places out of town (data/reach.json, src/around.js): one of our places,
// honest minutes, the town spot they count from, and the page they come from.
{
  const rc = await readJson('data/reach.json'),
    where = new Map();
  for (const id of meta.cityOrder) {
    const c = await readJson(`data/cities/${id}.json`);
    for (const p of c.items) where.set(p.id, c);
  }
  const span = (m) =>
    Array.isArray(m) && m.length === 2 && m.every(Number.isInteger) && m[0] >= 10 && m[0] <= m[1];
  for (const [id, r] of Object.entries(rc.places)) {
    const w = `reach ${id}`,
      c = where.get(id);
    if (!c) err(`${w}: no place of ours`);
    if (!span(r.min) || (r.car && !span(r.car))) err(`${w}: min and car are [shortest, longest]`);
    if (!['train', 'bus', 'car'].includes(r.by)) err(`${w}: by ${r.by}`);
    if (!r.way || r.way.length > 30 || !r.from || r.from.length > 30)
      err(`${w}: way and from, 30 at most`);
    if (!Array.isArray(r.at) || (c && Math.hypot(r.at[0] - c.lat, r.at[1] - c.lon) > 0.2))
      err(`${w}: at is a spot in town`);
    if (!/^https:\/\/\S+$/.test(r.src || '')) err(`${w}: src is the page the time comes from`);
    if (r.on != null && !(Number.isInteger(r.on) && r.on > 0 && r.on <= 30)) err(`${w}: on`);
    const extra = Object.keys(r).filter(
      (k) => !['min', 'by', 'way', 'from', 'at', 'on', 'car', 'src'].includes(k),
    );
    if (extra.length) err(`${w}: unknown ${extra.join(', ')}`);
  }
}
// Roads and parks (data/roads.json, src/roads.js): airports only for towns with no Getting in card,
// drives between two of our cities with their stops in order, and park charges with a source.
{
  const rd = await readJson('data/roads.json'),
    ar = await readJson('data/arrival.json'),
    places = new Set();
  for (const id of meta.cityOrder)
    for (const p of (await readJson(`data/cities/${id}.json`)).items) places.add(p.id);
  const https = (u) => /^https:\/\/\S+$/.test(u || ''),
    day = (d) => /^\d{4}-\d\d-\d\d$/.test(d || '');
  for (const [id, list] of Object.entries(rd.airports)) {
    if (!meta.cityOrder.includes(id)) err(`roads airports ${id}: no city of ours`);
    if (ar.cities[id]) err(`roads airports ${id}: has a Getting in card, which wins; drop it here`);
    for (const [code, name, lo, hi, by] of list)
      if (!/^[A-Z]{3}$/.test(code) || !name || !(lo >= 10 && lo <= hi && hi <= 600))
        err(`roads airports ${id}: [code, name, shortest, longest] ${code}`);
      else if (by && by !== 'ferry') err(`roads airports ${id}: by ferry or nothing`);
  }
  for (const [key, d] of Object.entries(rd.drives)) {
    const ids = key.split('|'),
      w = `roads drive ${key}`;
    if (ids.length !== 2 || !ids.every((id) => meta.cityOrder.includes(id)))
      err(`${w}: two cities`);
    if (!d.name || !d.signal || !d.fuel || !https(d.src)) err(`${w}: name, signal, fuel, src`);
    for (const p of d.covers || []) if (!places.has(p)) err(`${w}: covers ${p}, no place of ours`);
    let last = 0;
    for (const [m, name, lat, lon, stay, note] of d.stops) {
      if (!(m > last && m < d.min[0])) err(`${w}: ${name} out of order`);
      last = m;
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || !(stay >= 5 && stay <= 180) || !note)
        err(`${w}: ${name} needs a spot, minutes to stay and a note`);
    }
  }
  for (const [country, p] of Object.entries(rd.passes)) {
    const w = `roads passes ${country}`;
    if (!['day', 'park'].includes(p.by) || !(p.car > 0) || p.year?.length !== 2 || !https(p.src))
      err(`${w}: by, car, year, src`);
    if (p.free && (!day(p.free.from) || !(p.free.from < p.free.to) || !https(p.free.src)))
      err(`${w}: free from, to, src`);
    for (const id of Object.keys(p.parks))
      if (!meta.cityOrder.includes(id)) err(`${w}: ${id} is no city of ours`);
  }
}
// Something to enjoy at home before the trip (data/taste.json, src/taste.js): countries we have, each
// id once, a known kind, words that fit a phone, a maker and year for every book, film and named
// tune, real cities of that country in `at`.
{
  const tw = await readJson('data/taste.json'),
    where = new Map(),
    ids = new Set();
  for (const id of meta.cityOrder)
    where.set(id, (await readJson(`data/cities/${id}.json`)).country);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tw.checked)) err('taste: checked is a date');
  for (const [country, list] of Object.entries(tw.countries)) {
    if (![...where.values()].includes(country)) err(`taste: no country ${country}`);
    for (const x of list) {
      const w = `taste ${country} ${x.id}`;
      if (!/^[a-z0-9-]+$/.test(x.id) || ids.has(x.id)) err(`${w}: id, once`);
      ids.add(x.id);
      if (!['read', 'watch', 'listen', 'cook', 'learn'].includes(x.k)) err(`${w}: kind ${x.k}`);
      if (!x.t || x.t.length > 44) err(`${w}: title, 44 at most`);
      if (!x.line || x.line.length > 90) err(`${w}: line, 90 at most`);
      if (Boolean(x.by) !== Boolean(x.y)) err(`${w}: by and y go together`);
      if (['read', 'watch'].includes(x.k) && !x.by) err(`${w}: who made it, and when`);
      if (x.y != null && !(Number.isInteger(x.y) && x.y > 1000 && x.y < 2100)) err(`${w}: y`);
      if (!/^https:\/\/\S+$/.test(x.src || '')) err(`${w}: src is https`);
      for (const c of x.at || []) if (where.get(c) !== country) err(`${w}: at ${c}`);
      const extra = Object.keys(x).filter(
        (k) => !['id', 'k', 't', 'by', 'y', 'line', 'src', 'at', 'grown'].includes(k),
      );
      if (extra.length) err(`${w}: unknown ${extra.join(', ')}`);
    }
  }
}
// Closed for works (data/works.json, src/app/13-works.js): one of our places, real dates in order,
// words that fit a phone and an https source. One that is over is a warning: take it out.
{
  const wk = await readJson('data/works.json'),
    placeIds = new Set(),
    today = new Date().toISOString().slice(0, 10),
    isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
  for (const id of meta.cityOrder)
    for (const p of (await readJson(`data/cities/${id}.json`)).items) placeIds.add(p.id);
  if (!isDay(wk.checked)) err('works: checked is a date');
  for (const [id, v] of Object.entries(wk.places)) {
    const w = `works ${id}`;
    if (!placeIds.has(id)) err(`${w}: no place of ours`);
    for (const k of ['from', 'to']) if (v[k] != null && !isDay(v[k])) err(`${w}: ${k} ${v[k]}`);
    if (v.from && v.to && v.from > v.to) err(`${w}: from is after to`);
    if (v.to && v.to < today) warn(`${w}: over since ${v.to}, take it out`);
    if (v.until && !v.to && !v.good) err(`${w}: until needs a to date, so it can end`);
    if (v.until && v.until.length > 24) err(`${w}: until, 24 at most`);
    if (typeof v.what !== 'string' || !v.what || v.what.length > 120)
      err(`${w}: what, 120 at most`);
    if (v.do != null && (!v.do || v.do.length > 110)) err(`${w}: do, 110 at most`);
    if (!/^https:\/\/\S+$/.test(v.url || '')) err(`${w}: url is https`);
    const extra = Object.keys(v).filter(
      (k) => !['from', 'to', 'until', 'part', 'good', 'what', 'do', 'url'].includes(k),
    );
    if (extra.length) err(`${w}: unknown ${extra.join(', ')}`);
  }
}
// Tricks at the sight (data/traps.json, src/traps.js): each names one of our places, one or two
// tricks of a known kind in words that fit a phone, and an https real ticket site.
{
  const tp = await readJson('data/traps.json'),
    placeIds = new Set();
  for (const id of meta.cityOrder)
    for (const p of (await readJson(`data/cities/${id}.json`)).items) placeIds.add(p.id);
  const KINDS = [
    'tix',
    'photo',
    'gift',
    'shut',
    'guide',
    'ride',
    'pocket',
    'shop',
    'talk',
    'swap',
    'paw',
    'car',
    'rule',
  ];
  for (const [id, t] of Object.entries(tp.places)) {
    const w = `traps ${id}`;
    if (!placeIds.has(id)) err(`${w}: no place of ours`);
    if (!Array.isArray(t.w) || !t.w.length || t.w.length > 2) err(`${w}: w has 1 or 2 tricks`);
    for (const x of t.w || []) {
      if (!KINDS.includes(x[0])) err(`${w}: kind ${x[0]}`);
      if (typeof x[1] !== 'string' || !x[1] || x[1].length > 64) err(`${w}: what, 64 at most`);
      if (typeof x[2] !== 'string' || !x[2] || x[2].length > 56) err(`${w}: do, 56 at most`);
    }
    if (t.real != null && !/^https:\/\/\S+$/.test(t.real)) err(`${w}: real is an https url`);
    const extra = Object.keys(t).filter((k) => !['w', 'real'].includes(k));
    if (extra.length) err(`${w}: unknown ${extra.join(', ')}`);
  }
  for (const s of tp.sources || [])
    if (!s.title || !/^https:\/\/\S+$/.test(s.url)) err('traps sources: {title, https url}');
}
// Over-65 prices and station help (data/senior.json, src/senior.js): a place of ours, both prices or
// who alone gets the lower one, and the operator's own page.
{
  const sn = await readJson('data/senior.json'),
    items = new Set(),
    countries = new Set();
  for (const id of meta.cityOrder) {
    const c = await readJson(`data/cities/${id}.json`);
    countries.add(c.country);
    for (const p of c.items) items.add(p.id);
  }
  const page = (x, w) => /^https:\/\/\S+$/.test(x.url) || err(`${w}: url is an https page`);
  for (const [id, x] of Object.entries(sn.places)) {
    const w = `senior ${id}`;
    if (!items.has(id)) err(`${w}: no place of ours`);
    if (!x.age || !x.note || (x.who ? x.now || x.was : !x.now || !x.was))
      err(`${w}: age, note, and either who or now + was`);
    page(x, w);
  }
  for (const part of ['parks', 'fares', 'help'])
    for (const [k, x] of Object.entries(sn[part])) {
      const w = `senior ${part} ${k}`;
      if (!countries.has(k)) err(`${w}: no country of ours`);
      page(x, w);
      if (part === 'fares' && !(x.title && x.note)) err(`${w}: title and note`);
      if (part === 'help' && !(x.name && x.when && (x.tel || x.form)))
        err(`${w}: name, when, and a phone or form`);
    }
}
// What teenagers pay (data/teen.json, src/teens.js): the last age, both prices, and the operator's page.
{
  const tn = await readJson('data/teen.json'),
    items = new Set(),
    countries = new Set();
  for (const id of meta.cityOrder) {
    const c = await readJson(`data/cities/${id}.json`);
    countries.add(c.country);
    for (const p of c.items) items.add(p.id);
  }
  const page = (x, w) => /^https:\/\/\S+$/.test(x.url) || err(`${w}: url is an https page`);
  for (const [id, x] of Object.entries(tn.places)) {
    const w = `teen ${id}`;
    if (!items.has(id)) err(`${w}: no place of ours`);
    if (x.ask ? x.now : !(x.to > 12 && x.to < 18 && x.now && x.was))
      err(`${w}: either ask, or to (13-17), now and was`);
    page(x, w);
  }
  for (const [part, known] of [
    ['rides', new Set(meta.cityOrder)],
    ['trains', countries],
  ])
    for (const [k, x] of Object.entries(tn[part])) {
      const w = `teen ${part} ${k}`;
      if (!known.has(k)) err(`${w}: not one of ours`);
      if (!x.rows?.length || (part === 'rides' && !(x.ico && x.name && x.today)))
        err(`${w}: rows, and for a city ico, name and today`);
      page(x, w);
    }
}
// Ways in with a wheelchair (data/chair.json, src/chair.js): a place of ours, words that fit a phone,
// the page they came from. A wrong one strands someone, so a passing state has a day to look again.
{
  const wh = await readJson('data/chair.json'),
    items = new Set();
  for (const id of meta.cityOrder)
    for (const p of (await readJson(`data/cities/${id}.json`)).items) items.add(p.id);
  const page = (u, w) => /^https:\/\/\S+$/.test(u || '') || err(`${w}: url is an https page`),
    phone = (t, w) => t == null || /^\+[\d ]{8,20}$/.test(t) || err(`${w}: tel starts with +`),
    KEYS = ['level', 'way', 'no', 'loo', 'free', 'recheck', 'url'];
  for (const [id, x] of Object.entries(wh.places)) {
    const w = `chair ${id}`;
    if (!items.has(id)) err(`${w}: no place of ours`);
    if (![0, 1, 2].includes(x.level)) err(`${w}: level 0, 1 or 2`);
    if (!x.way || x.way.length > 100) err(`${w}: way, 100 at most`);
    for (const k of ['no', 'free']) if (x[k] && x[k].length > 70) err(`${w}: ${k}, 70 at most`);
    if (x.recheck && x.recheck < new Date().toISOString().slice(0, 10))
      warn(`${w}: look it up again, it was due ${x.recheck}`);
    page(x.url, w);
    const extra = Object.keys(x).filter((k) => !KEYS.includes(k));
    if (extra.length) err(`${w}: unknown ${extra.join(', ')}`);
  }
  for (const [id, x] of Object.entries(wh.cities)) {
    const w = `chair city ${id}`;
    if (!meta.cityOrder.includes(id)) err(`${w}: no city of ours`);
    if (!['bus', 'train'].includes(x.by) || x.air?.length !== 3 || !x.ride?.length || !x.taxi?.how)
      err(`${w}: by, air [icon, words, url], ride and taxi`);
    for (const u of [x.air[2], ...x.src]) page(u, w);
    phone(x.taxi.tel, w);
    if (x.fly) (page(x.fly.url, w), phone(x.fly.tel, w));
  }
  for (const [k, x] of Object.entries(wh.trains)) {
    const w = `chair train ${k}`;
    if (!k.split('>').every((id) => meta.cityOrder.includes(id))) err(`${w}: from>to, our cities`);
    // No gate when the railway names no time: we don't make one up.
    if (!x.name || (x.gate != null && !(x.gate >= 15)) || !x.rows?.length)
      err(`${w}: name, rows, and a gate of 15 or more if known`);
    if (x.book) page(x.book, w);
    page(x.url, w);
    phone(x.tel, w);
  }
  for (const u of [wh.air.url, wh.air.ask]) page(u, 'chair air');
}
// Small things to spot (data/spots.json, src/spots.js): each belongs to a city of ours (and maybe
// a place in it), has short words, a drawing in the palette's colours and the page it came from.
{
  const sp = await readJson('data/spots.json'),
    seen = new Set();
  for (const [cid, list] of Object.entries(sp.cities)) {
    if (!meta.cityOrder.includes(cid)) {
      err(`spots ${cid}: no city of ours`);
      continue;
    }
    const places = new Set((await readJson(`data/cities/${cid}.json`)).items.map((p) => p.id));
    if (list.length < 3 || list.length > 8) err(`spots ${cid}: 3 to 8 of them`);
    for (const s of list) {
      const w = `spots ${s.id}`;
      if (!s.id?.startsWith(cid + '-') || !/^[a-z][a-z0-9-]{2,59}$/.test(s.id))
        err(`${w}: id starts with the city's id`);
      if (seen.has(s.id)) err(`${w}: twice`);
      seen.add(s.id);
      if (!['look', 'taste', 'sound', 'view', 'try'].includes(s.kind)) err(`${w}: kind ${s.kind}`);
      if (!s.name || s.name.length > 30) err(`${w}: name, 30 at most`);
      if (!s.hint || s.hint.length > 104) err(`${w}: hint, 104 at most`);
      if (s.place != null && !places.has(s.place)) err(`${w}: no place ${s.place} in the city`);
      if (!/^https:\/\/\S+$/.test(s.url || '')) err(`${w}: url is https`);
      if (!(s.art || '').split('|').every((x) => /^[KOTSCYGBR]M[-0-9a-zA-Z. ]+$/i.test(x)))
        err(`${w}: art is colour letter + path, split by |`);
      const extra = Object.keys(s).filter(
        (k) => !['id', 'kind', 'name', 'hint', 'place', 'art', 'url'].includes(k),
      );
      if (extra.length) err(`${w}: unknown ${extra.join(', ')}`);
    }
  }
}
// Ride easy (data/ride.json, src/ride.js): boats and bendy roads name our own places and towns,
// with a kind, a 1-3 roughness and short words that fit one line on a phone.
{
  const rd = await readJson('data/ride.json'),
    placeIds = new Set();
  for (const id of meta.cityOrder)
    for (const p of (await readJson(`data/cities/${id}.json`)).items) placeIds.add(p.id);
  const KEYS = ['k', 'r', 'm', 's', 'w', 'e', 'how'];
  const one = (w, x, town) => {
    if (!['sea', 'road'].includes(x.k)) err(`${w}: k is sea or road`);
    if (![1, 2, 3].includes(x.r)) err(`${w}: r is 1, 2 or 3`);
    if (x.m != null && !(Number.isInteger(x.m) && x.m > 0 && x.m <= 600)) err(`${w}: m minutes`);
    for (const k of ['w', 'e', 'how'])
      if (x[k] != null && (typeof x[k] !== 'string' || !x[k] || x[k].length > 40))
        err(`${w}: ${k}, 40 characters at most`);
    if (town && !x.how) err(`${w}: a town ride says how (the bus, the road)`);
    const extra = Object.keys(x).filter((k) => !KEYS.includes(k));
    if (extra.length) err(`${w}: unknown ${extra.join(', ')}`);
  };
  for (const [id, x] of Object.entries(rd.places)) {
    if (!placeIds.has(id)) err(`ride ${id}: no place of ours`);
    one(`ride ${id}`, x, false);
  }
  for (const [id, x] of Object.entries(rd.towns)) {
    if (!meta.cityOrder.includes(id)) err(`ride ${id}: no city of ours`);
    one(`ride ${id}`, x, true);
  }
  for (const s of rd.sources || [])
    if (!s.title || !/^https:\/\/\S+$/.test(s.url)) err('ride sources: {title, https url}');
}
// Medicines across borders (data/meds.json, src/meds.js): every kind has a default, strict
// countries are guide countries, levels 1-4 with short words, a permit says how many days ahead.
{
  const md = await readJson('data/meds.json'),
    gc = await readJson('data/guide.json'),
    KINDS = ['rx', 'adhd', 'pain', 'sleep', 'cold', 'needle', 'cbd'];
  const rule = (w, r) => {
    if (!Array.isArray(r) || ![1, 2, 3, 4].includes(r[0])) err(`${w}: [level 1-4, words]`);
    else if (typeof r[1] !== 'string' || !r[1] || r[1].length > 120)
      err(`${w}: words, 120 characters at most`);
  };
  if (!/^\d{4}-\d\d-\d\d$/.test(md.checked || '')) err('meds: checked date');
  for (const k of KINDS) rule(`meds default ${k}`, md.default?.[k]);
  for (const [n, c] of Object.entries(md.countries || {})) {
    if (!gc.countries[n]) err(`meds ${n}: not a guide country`);
    for (const [k, v] of Object.entries(c)) {
      if (k === 'src') {
        if (!v.length || v.some((s) => !s.title || !/^https:\/\/\S+$/.test(s.url)))
          err(`meds ${n}: src [{title, https url}]`);
      } else if (k === 'apply') {
        if (!Number.isInteger(v.days) || v.days < 1 || v.days > 60 || !v.name)
          err(`meds ${n}: apply {days, name, url?}`);
        if (v.url && !/^https:\/\/\S+$/.test(v.url)) err(`meds ${n}: apply url`);
      } else if (KINDS.includes(k)) rule(`meds ${n} ${k}`, v);
      else err(`meds ${n}: unknown ${k}`);
    }
    if (!c.src) err(`meds ${n}: needs a source`);
  }
  for (const s of md.sources || [])
    if (!s.title || !/^https:\/\/\S+$/.test(s.url)) err('meds sources: {title, https url}');
}
// Sleep well (data/sleep.json, src/sleep.js): countries are guide countries, cities are ours, dawn
// angles are real Fajr angles, a city's sounds say what helps, sources are links.
{
  const sl = await readJson('data/sleep.json'),
    gc = await readJson('data/guide.json'),
    ICONS = (await readFile(path.join(root, 'src/app/00-icons.js'), 'utf8'))
      .match(/^  [a-z]+(?=: )/gm)
      .map((x) => x.trim());
  if (!/^\d{4}-\d\d-\d\d$/.test(sl.checked || '')) err('sleep: checked date');
  const country = (w, n) => !gc.countries[n] && err(`sleep ${w} ${n}: not a guide country`),
    city = (w, id) => !meta.cityOrder.includes(id) && err(`sleep ${w} ${id}: no city of ours`),
    angle = (w, a) => !(a >= 12 && a <= 20) && err(`sleep ${w}: a Fajr angle is 12-20°`);
  for (const n of [...(sl.noAir || []), ...(sl.late || [])]) country('list', n);
  for (const [n, a] of Object.entries(sl.call?.countries || {})) (country('call', n), angle(n, a));
  for (const [id, a] of Object.entries(sl.call?.cities || {})) (city('call', id), angle(id, a));
  for (const id of sl.call?.not || []) city('call not', id);
  for (const [id, rows] of Object.entries(sl.cities || {})) {
    city('cities', id);
    for (const r of rows)
      if (
        !Array.isArray(r) ||
        !ICONS.includes(r[0]) ||
        !r[1] ||
        r[1].length > 40 ||
        !r[2] ||
        r[2].length > 60
      )
        err(`sleep ${id}: [icon, title up to 40, what helps up to 60]`);
  }
  for (const s of sl.sources || [])
    if (!s.title || !/^https:\/\/\S+$/.test(s.url)) err('sleep sources: {title, https url}');
}
// Up high (data/height.json, src/high.js): every city has a height (a new city needs the
// "Fetch city heights" workflow, or a hand fix), heights make sense, lower hints and fixes name
// our own cities and places.
{
  const h = await readJson('data/height.json'),
    placeIds = new Set();
  for (const id of meta.cityOrder)
    for (const p of (await readJson(`data/cities/${id}.json`)).items) placeIds.add(p.id);
  const ok = (m) => Number.isFinite(m) && m >= 0 && m < 9000;
  for (const id of meta.cityOrder)
    if (!ok(h.fix?.cities?.[id] ?? h.cities[id]))
      err(`height ${id}: no height (push seeds/heights/request.json or add a fix)`);
  for (const [k, list] of [
    ['cities', new Set(meta.cityOrder)],
    ['places', placeIds],
  ])
    for (const [id, m] of [...Object.entries(h[k]), ...Object.entries(h.fix?.[k] || {})]) {
      if (!list.has(id)) err(`height ${id}: no ${k === 'cities' ? 'city' : 'place'} of ours`);
      if (!ok(m)) err(`height ${id}: metres 0-9000`);
    }
  for (const [id, w] of Object.entries(h.lower || {}))
    if (!meta.cityOrder.includes(id) || !w || w.length > 60) err(`height lower ${id}: short words`);
  for (const s of h.sources || [])
    if (!s.title || !/^https:\/\/\S+$/.test(s.url)) err('height sources: {title, https url}');
}
// Easy on the legs (data/legs.json, src/legs.js): known cities and places, scales, short words,
// icons the app draws, https sources.
{
  const lg = await readJson('data/legs.json'),
    icons = new Set(
      (await readFile(path.join(root, 'src/app/00-icons.js'), 'utf8'))
        .match(/^  [a-z]+(?=:)/gm)
        .map((x) => x.trim()),
    ),
    cityOf = new Map();
  for (const id of meta.cityOrder)
    for (const p of (await readJson(`data/cities/${id}.json`)).items) cityOf.set(p.id, id);
  if (!lg.checked) err('legs: no checked date');
  const KEYS = ['hills', 'ground', 'lift', 'lw', 'easy', 'rest', 'help', 'bags', 'src'];
  for (const [id, v] of Object.entries(lg.cities)) {
    const w = `legs ${id}`;
    if (!meta.cityOrder.includes(id)) err(`${w}: no city of ours`);
    for (const f of ['hills', 'ground']) if (![0, 1, 2].includes(v[f])) err(`${w}: ${f} 0-2`);
    if ('lift' in v && (![0, 1, 2, 3].includes(v.lift) || !v.lw || v.lw.length > 64))
      err(`${w}: lift 0-3 with lw, one short line`);
    if ('lw' in v && !('lift' in v)) err(`${w}: lw without lift`);
    if (!v.easy?.length || v.easy.length > 3) err(`${w}: 1-3 easier ways`);
    for (const e of v.easy || [])
      if (!icons.has(e[0]) || !e[1] || e[1].length > 72) err(`${w}: easy [icon, short words]`);
    for (const f of ['rest', 'help', 'bags'])
      if (v[f] && v[f].length > 96) err(`${w}: ${f}, one short line`);
    for (const s of v.src || [])
      if (!s.title || !/^https:\/\/\S+$/.test(s.url)) err(`${w}: src {title, https url}`);
    const extra = Object.keys(v).filter((x) => !KEYS.includes(x));
    if (extra.length) err(`${w}: unknown ${extra.join(', ')}`);
  }
  for (const [id, v] of Object.entries(lg.places)) {
    const w = `legs ${id}`;
    if (!cityOf.has(id)) err(`${w}: no place of ours`);
    if (!Array.isArray(v) || v.length < 2 || v.length > 3 || ![0, 1, 2].includes(v[0]))
      err(`${w}: [climb 0-2, what, easier?]`);
    if (!v[1] || v[1].length > 64) err(`${w}: what, one short line`);
    if (v[2] !== undefined && (!v[2] || v[2].length > 80)) err(`${w}: easier, one short line`);
  }
}
if (festOld.length)
  warn(`festivals to look up again, their last known dates have passed: ${festOld.join('; ')}`);

// Holidays and days off (data/holidays.json, src/holidays.js): every guide country has days,
// dates are real and in order, week and big-week keys are ones the app words, and the dates still
// reach a year ahead (else run scripts/holiday-dates.py again).
{
  const hd = await readJson('data/holidays.json'),
    gc = await readJson('data/guide.json'),
    meta = await readJson('data/meta.json'),
    ids = new Set(meta.cityOrder),
    WEEK = ['sun', 'sunsoft', 'mon', 'montue', 'fri', 'frinoon', 'shabbat'],
    SEASON = [
      'jp-gw',
      'jp-obon',
      'jp-ny',
      'cn-gw',
      'cn-may',
      'lny',
      'chuseok',
      'ramadan',
      'ramadan2',
      'holy',
      'ferragosto',
      'aout',
      'thanks',
    ],
    iso = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + 'T12:00:00Z'));
  const ahead = new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10);
  const days = (w, list) => {
    let last = '';
    for (const x of list) {
      if (!Array.isArray(x) || !iso(x[0]) || !x[1] || x[1].length > 70)
        err(`${w}: [date, name, flags?] ${JSON.stringify(x)}`);
      if (x[2] !== undefined && !/^b?e?$/.test(x[2])) err(`${w}: flags b|e`);
      if (x[0] < last) err(`${w}: dates out of order at ${x[0]}`);
      last = x[0];
    }
  };
  for (const k of Object.keys(gc.countries))
    if (!hd.countries[k]) err(`holidays: no entry for ${k}`);
  for (const [k, v] of Object.entries(hd.countries)) {
    const w = `holidays ${k}`;
    if (!['shut', 'mixed', 'open'].includes(v.on)) err(`${w}: on shut|mixed|open`);
    if (!v.d?.length) err(`${w}: no days`);
    days(w, v.d || []);
    if (v.d?.length && v.d.at(-1)[0] < ahead)
      warn(`${w}: dates end ${v.d.at(-1)[0]}, run scripts/holiday-dates.py`);
    for (const x of v.w || []) if (!WEEK.includes(x)) err(`${w}: unknown week ${x}`);
    for (const x of v.s || [])
      if (!iso(x[0]) || !iso(x[1]) || x[0] > x[1] || !SEASON.includes(x[2]))
        err(`${w}: season ${JSON.stringify(x)}`);
  }
  for (const [id, v] of Object.entries(hd.cities)) {
    if (!ids.has(id)) err(`holidays ${id}: no such city`);
    days(`holidays ${id}`, v);
  }
}
// Hajj and Umrah (data/journeys.json, src/journey.js): every rite points at a real place, a source,
// and words, things and differences that exist, and the years are real dates that still reach ahead.
{
  const j = await readJson('data/journeys.json'),
    here = new Set(),
    iso = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + 'T12:00:00Z')),
    SCHOOLS = ['hanafi', 'maliki', 'shafii', 'hanbali', 'jafari'],
    PARTS = ['dawn', 'sunrise', 'noon', 'sunset'];
  for (const id of ['mecca', 'medina'])
    for (const p of (await readJson(`data/cities/${id}.json`)).items || []) here.add(p.id);
  const known = (w, list, map) => {
    for (const k of list || []) if (!map[k]) err(`${w}: unknown ${k}`);
  };
  for (const [k, [title, url]] of Object.entries(j.src))
    if (!title || !/^https:\/\//.test(url)) err(`journeys src ${k}: needs a title and a link`);
  for (const [k, d] of Object.entries(j.diffs)) {
    const w = `journeys diff ${k}`;
    if (!d.src?.length) err(`${w}: no source`);
    known(w, d.src, j.src);
    for (const s of Object.keys(d.s)) if (!SCHOOLS.includes(s)) err(`${w}: unknown school ${s}`);
    if (!d.sunni && !d.all)
      for (const s of SCHOOLS.slice(0, 4)) if (!d.s[s]) err(`${w}: no ${s} view`);
  }
  for (const [y, v] of Object.entries(j.years)) {
    const dates = [v.d8, ...v.ram, v.last10, v.enter, v.leave, ...v.shut, v.reg, v.wallet, v.book];
    for (const d of dates) if (d && !iso(d)) err(`journeys ${y}: bad date ${d}`);
    if (!v.d8.startsWith(y)) err(`journeys ${y}: Hajj is in another year`);
    if (!(v.shut[0] < v.d8 && v.shut[1] > v.d8)) err(`journeys ${y}: Mecca's closed weeks`);
  }
  if (Number(Object.keys(j.years).at(-1)) < new Date().getUTCFullYear() + 1)
    warn('journeys: add the next Hajj years');
  for (const id of ['hajj', 'umrah']) {
    const x = j[id],
      steps = new Set();
    for (const p of x.places) if (!here.has(p)) err(`journeys ${id}: no such place ${p}`);
    for (const b of x.before) {
      known(`journeys ${id} ${b.id}`, b.src, j.src);
      if (!b.date && !(b.by > 0)) err(`journeys ${id} ${b.id}: by when?`);
    }
    for (const s of x.steps) {
      const w = `journeys ${id} ${s.id}`;
      if (steps.has(s.id)) err(`${w}: twice`);
      steps.add(s.id);
      if (!x.groups[s.g]) err(`${w}: unknown group ${s.g}`);
      if (s.at && !here.has(s.at)) err(`${w}: no such place ${s.at}`);
      if (!s.src?.length) err(`${w}: no source`);
      if (!s.do?.length) err(`${w}: nothing to do`);
      known(w, s.src, j.src);
      known(w, s.bring, j.kit);
      known(w, s.diff, j.diffs);
      known(w, s.dua, j.duas);
      if (s.g !== 'medina')
        for (const t of [s.from, s.to])
          if (
            !(Number.isInteger(t?.[0]) || ['a', 'z'].includes(t?.[0])) ||
            !(typeof t[1] === 'number' || PARTS.includes(t[1]))
          )
            err(`${w}: when? ${JSON.stringify(t)}`);
    }
  }
}
// The Buddhist circuit (data/buddha.json, src/circuit.js): real cities and places, known sources.
{
  const c = await readJson('data/buddha.json'),
    src = (w, x) => {
      if (!x?.length) err(`buddha ${w}: no source`);
      for (const k of x || []) if (!c.src[k]) err(`buddha ${w}: unknown source ${k}`);
    };
  for (const [id, s] of Object.entries(c.stages)) {
    const { items } = await readJson(`data/cities/${id}.json`);
    if (!items.some((p) => p.id === s.at)) err(`buddha ${id}: unknown place ${s.at}`);
    src(id, s.src);
  }
  for (const [k, w] of Object.entries(c.ways))
    for (const [id, n] of w.stops) if (!c.stages[id] || !(n > 0)) err(`buddha ${k}: ${id}`);
  for (const b of [...c.day, ...c.pack, ...c.packNepal]) if (!c.kit[b]) err(`buddha: unknown ${b}`);
  for (const x of c.before) {
    if (!(x.by > 0)) err(`buddha ${x.id}: by when?`);
    if (x.src) src(x.id, x.src);
  }
  src('rules', c.rulesSrc);
}

// The pilgrim walks (src/walks.js): stages that join up, end where they should and are long enough
// to count, each with a source.
for (const walk of ['camino', 'kumano', 'shikoku', 'tmb', 'av1']) {
  const c = await readJson(`data/${walk}.json`),
    here = new Set((await readJson(`data/cities/${c.city}.json`)).items.map((p) => p.id)),
    ids = new Set(),
    src = (w, x) => {
      for (const k of x.src || []) if (!c.src[k]) err(`${walk} ${w}: unknown source ${k}`);
    };
  for (const [k, w] of Object.entries(c.ways)) {
    // Ways that share stages name them, and each is written once.
    if (c.stages)
      w.stages = w.stages.map((id) => c.stages[id] || (err(`${walk} ${k}: no stage ${id}`), {}));
    const km = w.stages.reduce((a, s) => a + s.km, 0);
    if (km < c.minKm) err(`${walk} ${k}: ${km} km is too short`);
    if (Math.abs(km - w.km) > 1) err(`${walk} ${k}: the stages add up to ${km}, not ${w.km}`);
    if (w.stages[0].a !== w.start || w.stages.at(-1).b !== (w.end || c.goal))
      err(`${walk} ${k}: starts or ends in the wrong place`);
    w.stages.forEach((s, i) => {
      if (i && w.stages[i - 1].b !== s.a) err(`${walk} ${k}: a gap before ${s.id}`);
      if (!s.src?.length || !s.see?.length || !s.q) err(`${walk} ${s.id}: missing a part`);
      for (const b of s.bring || []) if (!c.kit[b]) err(`${walk} ${s.id}: unknown ${b}`);
      src(s.id, s);
      ids.add(s.id);
      if (!c.huts) return;
      // The climb and the way down have to end at the height of the next bed.
      const net = c.alt[s.b] - c.alt[s.a];
      if (!(Math.abs(s.up - s.down - net) <= 100))
        err(`${walk} ${s.id}: up ${s.up}, down ${s.down}, but the ends are ${net} m apart`);
      if (!(s.high?.[1] >= Math.max(c.alt[s.a], c.alt[s.b]))) err(`${walk} ${s.id}: high point?`);
      if (!s.out) err(`${walk} ${s.id}: no way out`);
      if ((i < w.stages.length - 1 || w.out) && !c.beds[s.beds]?.length)
        err(`${walk} ${s.id}: nowhere to sleep`);
    });
    if (w.out && !c.arrive.some((x) => x.id === 'back-' + k)) err(`${walk} ${k}: no way back`);
  }
  for (const x of [...(c.huts ? c.before : []), ...c.arrive])
    for (const k of x.way || []) if (!c.ways[k]) err(`${walk} ${x.id}: unknown way ${k}`);
  for (const h of Object.values(c.beds || {}).flat())
    if (!h.n || h.n.length > 60 || !h.s || (h.open && !(h.open[0] < h.open[1])))
      err(`${walk}: hut ${h.n}`);
  if (c.huts) src('huts', c.huts);
  src('rules', { src: c.rulesSrc });
  for (const p of c.skip || []) if (!here.has(p)) err(`${walk}: unknown place ${p}`);
  for (const b of [...c.day, ...c.pack]) if (!c.kit[b]) err(`${walk}: unknown ${b}`);
  for (const x of c.before) {
    if (!(x.by > 0) && !x.opens) err(`${walk} ${x.id}: by when?`);
    src(x.id, x);
  }
  for (const x of c.arrive) {
    if (ids.has(x.id)) err(`${walk} ${x.id}: twice`);
    if (x.at ? !here.has(x.at) : !x.q) err(`${walk} ${x.id}: where?`);
    src(x.id, x);
  }
}
for (const w of warnings) console.log('warning:', w);
for (const e of errors) console.log('ERROR:', e);
console.log(
  `${meta.cityOrder.length} cities, ${places} places, ${noCover} cities without a cover photo, ${warnings.length} warnings, ${errors.length} errors`,
);
if (errors.length) process.exit(1);
