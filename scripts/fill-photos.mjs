// Gives every place that has no lead photo one, from Wikimedia Commons, with credits.
// Runs in GitHub Actions (.github/workflows/fill-photos.yml): Wikipedia is not reachable from
// every dev environment. Push seeds/photos/request.json to run it.
//
//   node scripts/fill-photos.mjs                   # every city
//   node scripts/fill-photos.mjs --city lisbon     # some cities
//   node scripts/fill-photos.mjs --sheets          # also draw contact sheets for review
//
// A photo of the place itself is tried first, in this order:
//   1. the Wikidata image (P18) of the place's own item or article,
//   2. the lead photo of its Wikipedia article, when that article is about a place nearby,
//   3. its gallery photos (already taken from that article, see refresh-gallery.mjs),
//   4. a geotagged Commons photo a few steps from a confirmed pin whose file name carries the
//      place's name.
// Only when none of those exist does a place get a clearly labelled representative photo
// ("context": the app badges it "Representative cuisine/location photo"):
//   5. food: a photo from the article of the dish to order there, then of the cuisine,
//   6. sights: a photo from the article on the activity (a topic article with no coordinates),
//      else the nearest geotagged Commons photo around the pin.
// A city never shows the same picture twice. Places that already had a photo before this tool
// ran are never touched; the ones it filled are listed in seeds/photos/filled.json, so a re-run
// can improve them. seeds/photos/request.json "reject" lists files never to use for a place.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'TandemRoads/2.0 (https://github.com/mindfulmod/roam)';
const WIKI = 'https://en.wikipedia.org/w/api.php';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const WD = 'https://www.wikidata.org/w/api.php';
const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const readJson = async (p, d) => {
  try {
    return JSON.parse(await readFile(path.join(root, p), 'utf8'));
  } catch (e) {
    if (d !== undefined) return d;
    throw e;
  }
};
const writeJson = (p, v) => writeFile(path.join(root, p), JSON.stringify(v, null, 2) + '\n');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const km = (a, b) => {
  const r = Math.PI / 180,
    h =
      Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
      Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
const strip = (h) =>
  String(h || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
const last = {};
async function get(url, gap = 200, tries = 6) {
  const host = new URL(url).host;
  for (let i = 1; ; i++) {
    const wait = (last[host] || 0) + gap - Date.now();
    if (wait > 0) await sleep(wait);
    last[host] = Date.now();
    let res;
    try {
      res = await fetch(url, { headers: { 'User-Agent': UA } });
    } catch (e) {
      if (i >= tries) throw e;
      await sleep(1500 * 2 ** i);
      continue;
    }
    if (res.ok) return res;
    if (res.status === 404) return null;
    if (i >= tries || (res.status < 500 && res.status !== 429))
      throw new Error(`${res.status} ${url}`);
    const ra = Number(res.headers.get('retry-after'));
    await sleep(ra > 0 ? ra * 1000 : 1500 * 2 ** i);
  }
}
const api = async (base, params) =>
  (
    await get(base + '?' + new URLSearchParams({ format: 'json', formatversion: '2', ...params }))
  )?.json();

// Titles -> { title, coords, image, qid, images[] } following redirects.
const pageCache = new Map();
async function pages(titles) {
  const todo = [...new Set(titles.filter((t) => t && !pageCache.has(t)))];
  for (let i = 0; i < todo.length; i += 10) {
    const batch = todo.slice(i, i + 10);
    const j = await api(WIKI, {
      action: 'query',
      redirects: '1',
      titles: batch.join('|'),
      prop: 'coordinates|pageprops|pageimages|images',
      ppprop: 'disambiguation|wikibase_item',
      colimit: 'max',
      coprimary: 'primary',
      piprop: 'name',
      pilimit: 'max',
      imlimit: 'max',
    });
    const norm = new Map((j?.query?.normalized || []).map((n) => [n.from, n.to]));
    const redir = new Map((j?.query?.redirects || []).map((r) => [r.from, r.to]));
    const byTitle = new Map((j?.query?.pages || []).map((p) => [p.title, p]));
    for (const t of batch) {
      const n = norm.get(t) || t;
      const p = byTitle.get(redir.get(n) || n);
      if (!p || p.missing || p.pageprops?.disambiguation !== undefined) {
        pageCache.set(t, null);
        continue;
      }
      const c = p.coordinates?.[0];
      pageCache.set(t, {
        title: p.title,
        coords: c ? { lat: c.lat, lon: c.lon } : null,
        image: p.pageimage ? p.pageimage.replaceAll('_', ' ') : null,
        qid: p.pageprops?.wikibase_item || null,
        images: (p.images || []).map((x) => x.title.replace(/^File:/, '')),
      });
    }
    // "images" can continue over several requests; the first batch is enough for our use.
  }
  return (t) => pageCache.get(t) || null;
}

// Wikidata ids -> { image, coords }
const wdCache = new Map();
async function wikidata(ids) {
  const todo = [...new Set(ids.filter((q) => q && !wdCache.has(q)))];
  for (let i = 0; i < todo.length; i += 50) {
    const batch = todo.slice(i, i + 50);
    const j = await api(WD, { action: 'wbgetentities', ids: batch.join('|'), props: 'claims' });
    for (const q of batch) {
      const cl = j?.entities?.[q]?.claims || {};
      const img = cl.P18?.[0]?.mainsnak?.datavalue?.value?.replaceAll('_', ' ') || null;
      const co = cl.P625?.[0]?.mainsnak?.datavalue?.value;
      wdCache.set(q, { image: img, coords: co ? { lat: co.latitude, lon: co.longitude } : null });
    }
  }
}

const BAD =
  /(map|logo|flag|icon|plan\b|diagram|coat[_ ]of[_ ]arms|seal|locator|location|symbol|emblem|banner|signature|chart|graph|portrait|bust|painting|drawing|engraving|stamp|coin|banknote|poster|montage|collage|infobox|composite|menu|^iss\d|^sts\d|model|maquette|modell|aerial|satellite|sign\b|board|wiki|commons-logo|\.svg$|\.gif$|\.png$|\.tif)/i;
const OLD = /\b(1[0-8]\d\d|19[0-7]\d)\b/;
const FREE = /^(CC BY|CC0|Public domain|PD|Attribution)/i;
const infoCache = new Map();
async function imageInfo(files) {
  const todo = [...new Set(files.filter((f) => f && !infoCache.has(f)))];
  for (let i = 0; i < todo.length; i += 40) {
    const batch = todo.slice(i, i + 40);
    const j = await api(COMMONS, {
      action: 'query',
      prop: 'imageinfo|coordinates',
      iiprop: 'url|size|mime|extmetadata',
      iiurlwidth: '960',
      iiextmetadatafilter:
        'LicenseShortName|LicenseUrl|Artist|ImageDescription|ObjectName|DateTimeOriginal',
      titles: batch.map((f) => 'File:' + f).join('|'),
    });
    const norm = new Map((j?.query?.normalized || []).map((n) => [n.to, n.from]));
    for (const f of batch) infoCache.set(f, null);
    for (const p of j?.query?.pages || []) {
      const ii = p.imageinfo?.[0];
      if (!ii) continue;
      const m = ii.extmetadata || {};
      const c = p.coordinates?.[0];
      const row = {
        file: p.title.replace(/^File:/, ''),
        width: ii.width,
        height: ii.height,
        mime: ii.mime,
        thumb: ii.thumburl,
        url: ii.descriptionurl,
        author: strip(m.Artist?.value) || 'Wikimedia Commons contributor',
        license: strip(m.LicenseShortName?.value),
        licenseUrl: m.LicenseUrl?.value || ii.descriptionurl,
        desc: strip(m.ImageDescription?.value || m.ObjectName?.value),
        coords: c ? { lat: c.lat, lon: c.lon } : null,
        year:
          Number(strip(m.DateTimeOriginal?.value).match(/\b(1[0-9]{3}|20[0-9]{2})\b/)?.[1]) || null,
      };
      infoCache.set((norm.get(p.title) || p.title).replace(/^File:/, ''), row);
      infoCache.set(row.file, row);
    }
  }
  return (f) => infoCache.get(f) || null;
}
const usable = (r, minW = 640) =>
  r &&
  r.mime === 'image/jpeg' &&
  r.thumb &&
  FREE.test(r.license) &&
  !BAD.test(r.file) &&
  !OLD.test(r.file) &&
  !(r.year && r.year < 1975) &&
  r.width >= minW &&
  r.width / r.height >= 0.6 &&
  r.width / r.height <= 2.4;
const photoEntry = (r, alt, caption, context, contextNote) => ({
  id: 'commons:' + r.file,
  title: r.file.replaceAll(' ', '_'),
  commonsTitle: r.file,
  alt,
  url: r.url,
  author: r.author,
  license: r.license,
  licenseUrl: r.licenseUrl,
  provider: 'Wikimedia Commons',
  context,
  ...(contextNote ? { contextNote } : {}),
  caption,
  data: r.thumb,
});

// Words that say nothing about which place a file shows.
const STOP = new Set(
  'the and des del della der die das les los las von van with from cafe café restaurant bar bistro house kitchen food market street road temple church museum park garden palace tower bridge square shop store hall city old new grand great little saint santa san sant ristorante trattoria osteria taverna brasserie hotel center centre'.split(
    ' ',
  ),
);
const fold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const tokens = (s) =>
  fold(s)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !STOP.has(w));
function namesFile(name, file) {
  const t = tokens(name);
  if (!t.length) return false;
  const f = fold(file);
  const hit = t.filter((w) => f.includes(w)).length;
  return hit >= Math.min(2, t.length);
}
async function geoFiles(p, radius) {
  const j = await api(COMMONS, {
    action: 'query',
    list: 'geosearch',
    gscoord: `${p.lat}|${p.lon}`,
    gsradius: String(radius),
    gsnamespace: '6',
    gslimit: '50',
  });
  return (j?.query?.geosearch || []).map((g) => ({
    file: g.title.replace(/^File:/, ''),
    d: g.dist,
  }));
}
async function searchFiles(q) {
  const j = await api(COMMONS, {
    action: 'query',
    list: 'search',
    srsearch: q,
    srnamespace: '6',
    srlimit: '20',
  });
  return (j?.query?.search || []).map((x) => x.title.replace(/^File:/, ''));
}
const dishTitles = (s) => {
  const out = [];
  const m = String(s).match(/^(.*?)\s*\((.*)\)\s*$/);
  const main = (m ? m[1] : s).trim();
  out.push(main);
  if (m) out.push(...m[2].split(/,|;| or /).map((x) => x.trim()));
  // "grilled octopus" -> "Octopus as food" is too clever; plain capitalised forms are enough.
  return out.filter(Boolean).map((x) => x[0].toUpperCase() + x.slice(1));
};
const FOODY =
  /(food|dish|cuisine|meal|plate|platter|bowl|soup|noodle|rice|curry|stew|salad|bread|cake|pastr|dessert|sweet|kebab|grill|barbecue|bbq|seafood|fish|meat|chicken|pork|beef|lamb|mutton|dumpling|sushi|ramen|taco|pasta|pizza|cheese|breakfast|lunch|dinner|snack|tapas|mezze|meze|sandwich|pie\b|tart|biscuit|cookie|fried|roast|sauce|sausage|egg|tea\b|coffee|pancake|bun\b|cuisine|stall|street food)/i;
const PEOPLE =
  /(portrait|festival|billboard|advert|chef|headshot|politician|minister|president|interview|award|ceremony)/i;
const repUses = new Map();
const DEMONYM_FIX = {
  Türkiye: 'Turkey',
  'Israel and Palestine': 'Israel',
  USA: 'United States',
  UK: 'United Kingdom',
};

// ---------------------------------------------------------------------------------------------
const only = arg('--city')?.split(',');
const sheets = process.argv.includes('--sheets');
const meta = await readJson('data/meta.json');
const photos = await readJson('data/photos.json');
const gallery = await readJson('data/gallery.json');
const filled = await readJson('seeds/photos/filled.json', {});
const request = await readJson('seeds/photos/request.json', {});
const reject = request.reject || {};
// "places": redo only these places (after a review); every other filled photo stays as it is.
const redo = request.places?.length ? new Set(request.places) : null;
// "skip": places whose candidates were all wrong; they keep the "No photo yet" card.
const skip = new Set(request.skip || []);
const ids =
  only ||
  (request.cities?.length
    ? request.cities
    : redo
      ? [...new Set(meta.cityOrder.filter((c) => [...redo].some((id) => id.startsWith(c + '-'))))]
      : meta.cityOrder);
// Representative photos already in use count towards their limit of three.
for (const id of Object.keys(filled))
  if (photos[id]?.context && !redo?.has(id))
    repUses.set(photos[id].commonsTitle, (repUses.get(photos[id].commonsTitle) || 0) + 1);
const before = { places: 0, missing: 0 };
const counts = { exact: 0, representative: 0, none: 0 };
const bySource = {};
const report = [];
const sheetRows = [];

for (const cid of ids) {
  const city = await readJson(`data/cities/${cid}.json`);
  const cityName = city.name.split(' · ')[0];
  const todo = city.items.filter(
    (p) => !skip.has(p.id) && (redo ? redo.has(p.id) : !photos[p.id] || filled[p.id]),
  );
  for (const p of city.items)
    if (skip.has(p.id) && filled[p.id]) {
      delete photos[p.id];
      delete filled[p.id];
    }
  before.places += city.items.length;
  before.missing += city.items.filter((p) => !photos[p.id] || filled[p.id]).length;
  if (!todo.length) continue;
  for (const p of todo) if (filled[p.id]) delete photos[p.id];
  // Pictures already used anywhere in this city (cover included) are not used again.
  const used = new Set(
    [cid, ...city.items.map((p) => p.id)].map((id) => photos[id]?.commonsTitle).filter(Boolean),
  );
  const page = await pages([
    city.wiki,
    ...city.items.map((p) => p.wiki),
    ...todo.flatMap((p) => (p.mustOrder || []).slice(0, 3).flatMap(dishTitles)),
    ...todo.map((p) => p.cuisine).filter(Boolean),
    `Cuisine of ${DEMONYM_FIX[city.country] || city.country}`,
  ]);
  await wikidata(todo.flatMap((p) => [p.wikidata, page(p.wiki)?.qid]));

  const nearEnough = (p, c) =>
    c && km(p, c) <= (p.kind === 'see' ? (p.excursion || p.duration >= 6 ? 80 : 15) : 3);
  for (const p of todo) {
    const pg = page(p.wiki);
    // An article (or Wikidata item) that several places point at, or the city's own, is not
    // about this place alone; it may only lend a representative photo.
    const cityTitle = page(city.wiki)?.title;
    const sharedArticle =
      !pg ||
      pg.title === cityTitle ||
      city.items.filter((x) => page(x.wiki)?.title === pg.title).length > 1;
    const own = pg && !sharedArticle && !p.noReadership;
    const ownQid = p.wikidata && city.items.filter((x) => x.wikidata === p.wikidata).length === 1;
    const wd = (ownQid && wdCache.get(p.wikidata)) || (own ? wdCache.get(pg.qid) : null);
    const exact = [];
    // 1-2. Wikidata image and article lead photo, when they are about this place.
    if (wd?.image && (ownQid || nearEnough(p, wd.coords || pg?.coords)))
      exact.push(['wikidata', wd.image]);
    if (own && pg.image && nearEnough(p, pg.coords)) exact.push(['article', pg.image]);
    // 3. Gallery photos (from the place's own article).
    // (only when that article is this place's own and nearby; a topic article's gallery,
    // "Kitesurfing" say, can come from anywhere in the world).
    const ownNear = own && nearEnough(p, pg.coords);
    if (ownNear) for (const g of gallery[p.id] || []) exact.push(['gallery', g[0]]);
    // 4. A named photo right by a confirmed pin.
    let geo = [];
    if (!p.pinApproximate) {
      geo = await geoFiles(p, p.kind === 'see' ? 400 : 120).catch(() => []);
      for (const g of geo)
        if (
          namesFile(p.name, g.file) ||
          (p.local?.name && fold(g.file).includes(fold(p.local.name)))
        )
          exact.push(['nearby-named', g.file]);
    }
    const ok = (f) => !used.has(f) && !(reject[p.id] || []).includes(f);
    let info = await imageInfo(exact.map((x) => x[1]));
    let pick = exact.find(([, f]) => ok(f) && usable(info(f)));
    if (!pick) {
      // 4b. A Commons file named after the place, taken near it (or naming the city too).
      const found = (await searchFiles(`${p.name} ${cityName}`).catch(() => [])).filter((f) =>
        namesFile(p.name, f),
      );
      info = await imageInfo(found);
      // A one-word restaurant name ("Kanda") also names streets and rivers: it must be right there.
      const strong = tokens(p.name).length >= 2;
      const lim = p.kind === 'see' ? (p.excursion || p.duration >= 6 ? 60 : 8) : strong ? 1.5 : 0.2;
      const f = found.find((x) => {
        const r = info(x);
        return (
          ok(x) &&
          usable(r) &&
          (r.coords
            ? km(p, r.coords) <= lim
            : (strong || p.kind === 'see') && fold(x).includes(fold(cityName)))
        );
      });
      if (f) pick = ['named', f];
    }
    let context = false,
      note = '',
      caption = p.name;
    if (!pick) {
      // 5-6. Representative photos, clearly labelled as such.
      const rep = [];
      if (p.kind === 'eat') {
        for (const d of (p.mustOrder || []).slice(0, 3).flatMap(dishTitles)) {
          const dp = page(d);
          if (dp && !dp.coords)
            for (const f of [
              dp.image,
              ...dp.images.filter((x) => namesFile(dp.title, x) || namesFile(d, x)),
            ])
              if (f) rep.push(['dish', f, dp.title]);
        }
        // Commons files named after the dish.
        for (const d of (p.mustOrder || []).slice(0, 2).flatMap(dishTitles).slice(0, 2))
          if (tokens(d).length)
            for (const f of (await searchFiles(d).catch(() => [])).filter((x) => namesFile(d, x)))
              rep.push(['dish', f, d]);
        // Cuisine articles also hold maps, bottles and billboards: only their lead photo and
        // files that say they show food.
        const cu = page(p.cuisine);
        if (cu && !cu.coords)
          for (const f of [cu.image, ...cu.images.filter((x) => FOODY.test(x))])
            if (f) rep.push(['cuisine', f, cu.title]);
        const cc = page(`Cuisine of ${DEMONYM_FIX[city.country] || city.country}`);
        if (cc)
          for (const f of [cc.image, ...cc.images.filter((x) => FOODY.test(x))])
            if (f) rep.push(['cuisine', f, cc.title]);
        // Within the cuisine articles, a file named after one of the dishes comes first.
        const dishWords = (p.mustOrder || []).flatMap(dishTitles);
        const rank = (x) =>
          x[0] === 'dish' ? 0 : dishWords.some((d) => namesFile(d, x[1])) ? 1 : 2;
        rep.sort((a, b) => rank(a) - rank(b));
      } else {
        if (pg && !pg.coords && pg.title !== cityTitle)
          for (const f of [pg.image, ...pg.images]) if (f) rep.push(['topic', f, pg.title]);
        // A park or district article several places share.
        if (pg?.coords && pg.title !== cityTitle && nearEnough(p, pg.coords))
          for (const f of [pg.image, ...pg.images]) if (f) rep.push(['area', f, pg.title]);
        if (!geo.length) geo = await geoFiles(p, 600).catch(() => []);
        const hint = (f) => namesFile(p.area || '', f) || namesFile(p.name, f);
        for (const g of geo.sort((a, b) => hint(b.file) - hint(a.file) || a.d - b.d))
          rep.push(['nearby', g.file, '']);
      }
      const rinfo = await imageInfo(rep.map((x) => x[1]));
      // A representative photo is used at most three times across all cities.
      const r = rep.find(
        ([, f]) => ok(f) && (repUses.get(f) || 0) < 3 && usable(rinfo(f), 800) && !PEOPLE.test(f),
      );
      if (r) {
        pick = r;
        context = true;
        const what = rinfo(r[1]).desc || r[1].replace(/\.[a-z]+$/i, '').replaceAll('_', ' ');
        caption = what;
        note =
          r[0] === 'nearby'
            ? `Representative view near ${p.name}, not verified as the exact place. Shown: ${what}.`
            : r[0] === 'area'
              ? `Representative photo from ${r[2]}, not verified as ${p.name} itself. Shown: ${what}.`
              : r[0] === 'topic'
                ? `Representative photo of ${r[2].toLowerCase()}, not taken at this place. Shown: ${what}.`
                : `Representative ${r[0] === 'dish' ? 'dish' : 'cuisine'} (${r[2]}), not the named venue or proof of dietary suitability. Shown: ${what}.`;
      }
    }
    if (!pick) {
      counts.none++;
      report.push({ city: cid, id: p.id, kind: p.kind, name: p.name, source: 'none' });
      continue;
    }
    const r = infoCache.get(pick[1]);
    used.add(r.file);
    if (context) repUses.set(r.file, (repUses.get(r.file) || 0) + 1);
    photos[p.id] = photoEntry(
      r,
      context ? `${caption} (representative)` : `${p.name}, ${cityName}`,
      caption,
      context,
      note,
    );
    filled[p.id] = pick[0];
    counts[context ? 'representative' : 'exact']++;
    bySource[pick[0]] = (bySource[pick[0]] || 0) + 1;
    report.push({ city: cid, id: p.id, kind: p.kind, name: p.name, source: pick[0], file: r.file });
    sheetRows.push({
      city: cid,
      name: p.name,
      source: pick[0],
      thumb: r.thumb.replace('/960px-', '/330px-'),
    });
  }
  console.log(cid, todo.length, 'to fill');
  await writeJson('data/photos.json', photos);
  await writeJson('seeds/photos/filled.json', filled);
}

await mkdir(path.join(root, 'seeds/photos'), { recursive: true });
await writeJson('data/photos.json', photos);
await writeJson('seeds/photos/filled.json', filled);
await writeJson('seeds/photos/report.json', { before, counts, bySource, places: report });
console.log({ before, counts, bySource });

if (sheets && sheetRows.length) {
  // Contact sheets, 6 x 6 tiles, labelled with source and place, for a quick look.
  const sharp = (await import('sharp')).default;
  const dir = path.join(root, 'seeds/photos/sheets');
  await mkdir(dir, { recursive: true });
  const esc = (s) =>
    String(s).replace(
      /[&<>"]/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
    );
  for (let s = 0; s * 36 < sheetRows.length; s++) {
    const rows = sheetRows.slice(s * 36, s * 36 + 36);
    const tiles = [];
    for (const [i, r] of rows.entries()) {
      try {
        const buf = Buffer.from(await (await get(r.thumb, 100)).arrayBuffer());
        const img = await sharp(buf).resize(240, 160, { fit: 'cover' }).toBuffer();
        const label = Buffer.from(
          `<svg width="240" height="160"><rect x="0" y="128" width="240" height="32" fill="#000" opacity="0.72"/><text x="4" y="141" font-size="11" font-family="sans-serif" fill="#ffd27a">${esc(r.source)} · ${esc(r.city)}</text><text x="4" y="155" font-size="11" font-family="sans-serif" fill="#fff">${esc(r.name.slice(0, 38))}</text></svg>`,
        );
        tiles.push({
          input: await sharp(img)
            .composite([{ input: label }])
            .toBuffer(),
          left: (i % 6) * 244,
          top: Math.floor(i / 6) * 164,
        });
      } catch (e) {
        console.warn(r.name, e.message);
      }
    }
    await sharp({
      create: {
        width: 6 * 244,
        height: Math.ceil(rows.length / 6) * 164,
        channels: 3,
        background: '#fff',
      },
    })
      .composite(tiles)
      .jpeg({ quality: 70 })
      .toFile(path.join(dir, `sheet-${String(s + 1).padStart(3, '0')}.jpg`));
  }
}
