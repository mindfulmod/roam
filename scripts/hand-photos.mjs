// Hand-picked photos for places the automatic tool (fill-photos.mjs) could not fill, and for
// guide photos whose originals are gone. Two steps, both driven by seeds/photos/hand/request.json
// and run in Actions (.github/workflows/hand-photos.yml), since Wikimedia is not reachable from
// every dev environment:
//
//   1. "candidates": for each listed place (default: every place with no photo), search Commons
//      in several ways and draw numbered contact sheets (seeds/photos/hand/sheets, delete before
//      merging) plus seeds/photos/hand/candidates.json, so a person can pick by eye.
//   2. "picks": { placeId: { file, context?, note?, caption?, local? } } writes the chosen Commons
//      file into data/photos.json with full credits. `local: true` saves a whole copy (longer
//      side at most 960 px, real shape) to images/photos/<id>.webp, like the guide's own photos.
//      Picked places come off the fill-photos skip list.
//      Each row starts with the photo the place has now. "quick": true asks only the hand queries,
//      the place's Wikipedia article and one search, for long lists.
//      "handOnly": true (with quick) asks only the hand queries of the places that have some; a
//      query can be "wiki:<English article>" or "cat:<Commons category>".
//      "named": [placeId, ...] is for long lists of small venues: one search each, and only photos
//      whose own title, description, categories or tags name the venue and its city are drawn.
//      Places with no such photo are left off the sheets.
//      "more": { placeId: { ov?, inat?, street? } } looks past Commons, in collections whose licences
//      allow reuse and changes, and draws only what it finds there:
//        ov: [query, ...]          Openverse (Flickr, museums)
//        flickr: [page, ...]       Flickr pages found by hand ("<user>/<photo id>"); Flickr itself
//                                  says who took each and under which licence
//        inat: { taxon?, km? }     iNaturalist: what people saw within km of the pin
//        street: metres            KartaView and Panoramax: street-level photos around the pin
//      Picks from these are "ov:<id>", "fl:<user>/<photo id>", "inat:<photo id>", "kv:<photo id>" and "px:<picture id>",
//      and are always saved as local copies.
//   3. "look": [placeId, ...] draws the photos those places have now, 72 to a sheet
//      (seeds/photos/hand/sheets/look*.jpg), framed 3:2 as the app shows them, so a person can
//      check by eye that each one is the right place. Hotlinked photos can't be seen elsewhere.
//
//   node scripts/hand-photos.mjs
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'hand-photos/1.0';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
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
const strip = (h) =>
  String(h || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
let lastAt = 0;
async function get(url, tries = 6) {
  for (let i = 1; ; i++) {
    const wait = lastAt + 150 - Date.now();
    if (wait > 0) await sleep(wait);
    lastAt = Date.now();
    const res = await fetch(url, { headers: { 'User-Agent': UA } }).catch((e) => ({
      ok: false,
      status: String(e),
      headers: new Headers(),
    }));
    if (res.ok) return res;
    if (res.status === 404) return null;
    if (i >= tries) throw new Error(`${res.status} ${url}`);
    const ra = Number(res.headers.get('retry-after'));
    // Openverse can ask for hours once the runner's shared address is over its daily limit: give up
    // instead of holding the run.
    if (ra > 120) throw new Error(`${res.status}, asks to wait ${ra} s ${url}`);
    await sleep(ra > 0 ? ra * 1000 : 1500 * 2 ** i);
  }
}
// Commons answers 200 with an "error" when its search is busy: wait and ask again, or a busy
// search reads as "no photos".
async function api(params) {
  const url =
    COMMONS + '?' + new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  for (let i = 1; ; i++) {
    const j = await (await get(url))?.json();
    if (!j?.error) return j;
    // Busy comes and goes by the second, so many short waits find more than a few long ones.
    if (i >= 10) throw new Error(`${j.error.code} ${url}`);
    await sleep(2000);
  }
}

const FREE = /^(CC BY|CC0|Public domain|PD|Attribution)/i;
const BAD =
  /(map|logo|flag|icon|diagram|coat[_ ]of[_ ]arms|locator|symbol|emblem|signature|chart|graph|banknote|poster|menu|\.svg$|\.gif$|\.tif)/i;
const info = new Map();
// Files that are not on Commons carry their source in front ("ov:", "fl:", "inat:", ...).
const other = (f) => /^(ov|fl|inat|kv|px):/.test(f);
async function imageInfo(files) {
  const todo = [...new Set(files.filter((f) => f && !info.has(f) && !other(f)))];
  for (let i = 0; i < todo.length; i += 40) {
    const batch = todo.slice(i, i + 40);
    const j = await api({
      action: 'query',
      prop: 'imageinfo|coordinates',
      colimit: 'max',
      iiprop: 'url|size|mime|extmetadata',
      iiurlwidth: '960',
      iiextmetadatafilter:
        'LicenseShortName|LicenseUrl|Artist|ImageDescription|ObjectName|Categories',
      titles: batch.map((f) => 'File:' + f).join('|'),
    });
    const norm = new Map((j?.query?.normalized || []).map((n) => [n.to, n.from]));
    for (const f of batch) info.set(f, null);
    for (const p of j?.query?.pages || []) {
      const ii = p.imageinfo?.[0];
      if (!ii) continue;
      const m = ii.extmetadata || {};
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
        text: [p.title, m.ImageDescription?.value, m.ObjectName?.value, m.Categories?.value]
          .join(' ')
          .replace(/<[^>]*>/g, ' '),
        at: p.coordinates?.[0],
      };
      info.set((norm.get(p.title) || p.title).replace(/^File:/, ''), row);
      info.set(row.file, row);
    }
  }
}
const usable = (r) =>
  r &&
  /image\/(jpeg|png|webp)/.test(r.mime) &&
  r.thumb &&
  FREE.test(r.license) &&
  !BAD.test(r.file) &&
  r.width >= 640 &&
  r.width / r.height >= 0.45 &&
  r.width / r.height <= 2.6;
async function search(q, n = 12) {
  // "cat:<Commons category>": the photos filed under it.
  if (q.startsWith('cat:')) {
    const j = await api({
      action: 'query',
      list: 'categorymembers',
      cmtitle: 'Category:' + q.slice(4),
      cmtype: 'file',
      cmlimit: '40',
    }).catch(() => null);
    return (j?.query?.categorymembers || []).map((x) => x.title.replace(/^File:/, '')).slice(0, 12);
  }
  // "wiki:<article>": the photos an English Wikipedia article uses, without Commons' search.
  if (q.startsWith('wiki:')) {
    const url =
      'https://en.wikipedia.org/w/api.php?' +
      new URLSearchParams({
        format: 'json',
        formatversion: '2',
        action: 'query',
        redirects: '1',
        prop: 'images',
        titles: q.slice(5),
        imlimit: '100',
      });
    const j = await (await get(url))?.json();
    return (j?.query?.pages?.[0]?.images || [])
      .map((x) => x.title.replace(/^File:/, ''))
      .filter((f) => /\.(jpe?g|png|webp)$/i.test(f) && !BAD.test(f));
  }
  const j = await api({
    action: 'query',
    list: 'search',
    srsearch: q + ' filetype:bitmap',
    srnamespace: '6',
    srlimit: String(n),
  }).catch((e) => (log.push(`search "${q}" failed: ${e.message.slice(0, 120)}`), null));
  return (j?.query?.search || []).map((x) => x.title.replace(/^File:/, ''));
}
async function near(p, radius) {
  const j = await api({
    action: 'query',
    list: 'geosearch',
    gscoord: `${p.lat}|${p.lon}`,
    gsradius: String(radius),
    gsnamespace: '6',
    gslimit: '15',
  }).catch(() => null);
  return (j?.query?.geosearch || []).map((g) => g.title.replace(/^File:/, ''));
}

// Openverse (CC search over Flickr and others): a second source for places Commons lacks.
// Ids look like "ov:<uuid>"; only licences that allow reuse and changes are kept, and picks are
// always saved as local copies.
const OV = 'https://api.openverse.org/v1/images/';
const OV_LIC = { by: 'CC BY', 'by-sa': 'CC BY-SA', cc0: 'CC0', pdm: 'Public domain' };
const ovRow = (x) =>
  OV_LIC[x.license]
    ? {
        file: 'ov:' + x.id,
        width: x.width || 1024,
        height: x.height || 768,
        mime: 'image/jpeg',
        thumb: x.url,
        sheet: OV + x.id + '/thumb/',
        url: x.foreign_landing_url || x.url,
        author: strip(x.creator) || (x.source || 'Openverse') + ' contributor',
        license: `${OV_LIC[x.license]}${x.license_version && !/^(cc0|pdm)$/.test(x.license) ? ' ' + x.license_version : ''}`,
        licenseUrl: x.license_url || x.foreign_landing_url,
        desc: strip(x.title),
        text: [x.title, ...(x.tags || []).map((t) => t.name)].join(' '),
        provider: x.provider === 'flickr' ? 'Flickr' : strip(x.source || x.provider || 'Openverse'),
      }
    : null;
let ovFull = false;
async function ovSearch(q, n = 10) {
  // Over the day's limit: every further question would only be turned away again.
  if (ovFull) return [];
  const res = await get(
    OV +
      '?' +
      new URLSearchParams({
        q,
        license_type: 'commercial,modification',
        page_size: String(n),
        mature: 'false',
      }),
  ).catch((e) => {
    log.push(`Openverse "${q}" failed: ${e.message.slice(0, 160)}`);
    ovFull = /asks to wait/.test(e.message);
    return null;
  });
  const j = await res?.json().catch(() => null);
  const out = [];
  for (const x of j?.results || []) {
    if (/wikimedia/i.test(x.source || x.provider || '')) continue;
    const r = ovRow(x);
    if (r) (info.set(r.file, r), out.push(r.file));
  }
  return out;
}
async function ovInfo(file) {
  if (info.get(file)) return;
  const res = await get(OV + file.slice(3) + '/').catch(() => null);
  const x = await res?.json().catch(() => null);
  info.set(file, x ? ovRow(x) : null);
}

// Flickr's oEmbed answer: title, author, licence and the picture, for one photo page.
const FL_LIC = [
  [/\/licenses\/by\/([\d.]+)/, 'CC BY'],
  [/\/licenses\/by-sa\/([\d.]+)/, 'CC BY-SA'],
  [/\/publicdomain\/zero/, 'CC0'],
  [/\/publicdomain\/mark|\/commons\/usage|usa\.gov/, 'Public domain'],
];
async function flickrRow(page) {
  const url = `https://www.flickr.com/photos/${page}/`;
  const res = await get(
    `https://www.flickr.com/services/oembed/?${new URLSearchParams({ format: 'json', url, maxwidth: '1600', maxheight: '1600' })}`,
    3,
  ).catch((e) => (log.push(`Flickr ${page} failed: ${e.message.slice(0, 120)}`), null));
  const j = await res?.json().catch(() => null);
  if (!j?.url) return null;
  const says = String(j.license_url || '');
  const [re, name] = FL_LIC.find(([x]) => x.test(says)) || [];
  if (!name) {
    log.push(`Flickr ${page}: not free (${j.license || says || 'no licence given'})`);
    return null;
  }
  const version = says.match(re)[1];
  return {
    file: 'fl:' + page,
    width: Number(j.width) || 1024,
    height: Number(j.height) || 768,
    mime: 'image/jpeg',
    thumb: j.url,
    url,
    author: strip(j.author_name) || 'Flickr contributor',
    license: version ? `${name} ${version}` : name,
    licenseUrl: says.replace(/^http:/, 'https:'),
    desc: strip(j.title),
    text: String(j.title || ''),
    provider: 'Flickr',
  };
}

// iNaturalist: photos of what lives at a place, each with its own licence and position.
const INAT = 'https://api.inaturalist.org/v1/observations';
const INAT_LIC = {
  'cc-by': ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  'cc-by-sa': ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'],
  cc0: ['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
};
function inatRow(o, ph) {
  const lic = INAT_LIC[ph.license_code];
  if (!lic || !ph.url) return null;
  const [lon, lat] = o.geojson?.coordinates || [];
  return {
    file: 'inat:' + ph.id,
    width: ph.original_dimensions?.width || 1024,
    height: ph.original_dimensions?.height || 768,
    mime: 'image/jpeg',
    thumb: ph.url.replace('/square.', '/large.'),
    sheet: ph.url.replace('/square.', '/small.'),
    url: 'https://www.inaturalist.org/photos/' + ph.id,
    author: strip(o.user?.name || o.user?.login) || 'iNaturalist contributor',
    license: lic[0],
    licenseUrl: lic[1],
    desc: strip(o.taxon?.preferred_common_name || o.taxon?.name),
    text: o.place_guess || '',
    provider: 'iNaturalist',
    at: lat === undefined ? undefined : { lat, lon },
  };
}
async function inatSearch(p, { taxon, km = 5 }, n = 20) {
  const res = await get(
    INAT +
      '?' +
      new URLSearchParams({
        lat: String(p.lat),
        lng: String(p.lon),
        radius: String(km),
        photo_license: Object.keys(INAT_LIC).join(','),
        photos: 'true',
        // A blurred position can be 20 km off, which is no proof of the place.
        geoprivacy: 'open',
        order_by: 'votes',
        per_page: '60',
        ...(taxon ? { taxon_name: taxon } : {}),
      }),
  ).catch((e) => (log.push(`iNaturalist ${p.id} failed: ${e.message.slice(0, 160)}`), null));
  const j = await res?.json().catch(() => null);
  const out = [];
  for (const o of j?.results || []) {
    if (o.obscured) continue;
    const r = (o.photos || []).map((ph) => inatRow(o, ph)).find(Boolean);
    if (r) (info.set(r.file, r), out.push(r.file));
  }
  return out.slice(0, n);
}

// Street-level photos: KartaView (all CC BY-SA 4.0) and Panoramax (each picture says its licence).
const SA4 = ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'];
const KV = 'https://kartaview.org';
const kvRow = (x) => ({
  file: `kv:${x.sequence_id}/${x.sequence_index}`,
  width: 1280,
  height: 720,
  mime: 'image/jpeg',
  thumb: `${KV}/${x.name}`.replace(
    /^https:\/\/kartaview\.org\/storage(\d+)\//,
    'https://storage$1.openstreetcam.org/',
  ),
  url: `${KV}/details/${x.sequence_id}/${x.sequence_index}`,
  author: strip(x.username) || 'KartaView contributor',
  license: SA4[0],
  licenseUrl: SA4[1],
  desc: `Street photo ${x.shot_date || x.date_added || ''}`.trim(),
  text: '',
  provider: 'KartaView',
  at: { lat: Number(x.lat), lon: Number(x.lng) },
});
async function kvAround(p, metres) {
  const d = metres / 111000;
  const dx = d / Math.cos((p.lat * Math.PI) / 180);
  const res = await fetch(`${KV}/1.0/list/nearby-photos/`, {
    method: 'POST',
    headers: { 'User-Agent': UA },
    body: new URLSearchParams({
      ipp: '500',
      page: '1',
      bbTopLeft: `${p.lat + d},${p.lon - dx}`,
      bbBottomRight: `${p.lat - d},${p.lon + dx}`,
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(String(res.status));
  return ((await res.json()).currentPageItems || []).map(kvRow);
}
const PX = 'https://api.panoramax.xyz/api/search';
const pxRow = (x) => {
  const says = String(x.properties?.license || '');
  const lic = /by-sa/i.test(says)
    ? SA4
    : /etalab|licence-ouverte/i.test(says)
      ? [
          'Attribution (Etalab Open Licence 2.0)',
          'https://www.etalab.gouv.fr/licence-ouverte-open-licence/',
        ]
      : null;
  // A 360-degree picture is one warped strip, no use on a card.
  const round = x.properties?.['pers:interior_orientation']?.field_of_view === 360;
  if (!lic || round || !x.assets?.sd?.href) return null;
  const [lon, lat] = x.geometry?.coordinates || [];
  return {
    file: 'px:' + x.id,
    width: 2048,
    height: 1536,
    mime: 'image/jpeg',
    thumb: x.assets.sd.href,
    sheet: x.assets.thumb?.href || x.assets.sd.href,
    url: `https://api.panoramax.xyz/?focus=pic&pic=${x.id}`,
    author: strip((x.providers || []).at(-1)?.name) || 'Panoramax contributor',
    license: lic[0],
    licenseUrl: lic[1],
    desc: `Street photo ${String(x.properties?.datetime || '').slice(0, 10)}`.trim(),
    text: '',
    provider: 'Panoramax',
    at: { lat, lon },
  };
};
async function streetSearch(p, metres) {
  const asked = async (name, url, rows) => {
    const res = await get(url).catch(
      (e) => (log.push(`${name} ${p.id} failed: ${e.message.slice(0, 160)}`), null),
    );
    return rows((await res?.json().catch(() => null)) || {});
  };
  const kv = await kvAround(p, metres).catch(
    (e) => (log.push(`KartaView ${p.id} failed: ${e.message} ${e.cause?.code || ''}`), []),
  );
  const d = metres / 111000;
  const dx = d / Math.cos((p.lat * Math.PI) / 180);
  const px = await asked(
    'Panoramax',
    PX +
      '?' +
      new URLSearchParams({
        bbox: [p.lon - dx, p.lat - d, p.lon + dx, p.lat + d].map((v) => v.toFixed(6)).join(','),
        limit: '100',
      }),
    (j) => (j.features || []).map(pxRow),
  );
  // Neighbouring frames of one drive look the same: spread the choice over all of them.
  const spread = (all, n) => {
    const rows = all.filter(Boolean);
    const step = Math.max(1, rows.length / n);
    return Array.from({ length: Math.min(n, rows.length) }, (_, i) => rows[Math.floor(i * step)]);
  };
  return [...spread(kv, 20), ...spread(px, 20)].map((r) => (info.set(r.file, r), r.file));
}
async function otherInfo(file, p) {
  if (info.get(file)) return;
  if (file.startsWith('ov:')) return ovInfo(file);
  const id = file.slice(file.indexOf(':') + 1);
  const ask = async (url) =>
    (await (await get(url).catch(() => null))?.json().catch(() => null)) || {};
  if (file.startsWith('inat:')) {
    const o = (await ask(`${INAT}?photo_id=${id}`)).results?.[0];
    const ph = o?.photos.find((x) => String(x.id) === id);
    info.set(file, ph ? inatRow(o, ph) : null);
  } else if (file.startsWith('fl:')) {
    info.set(file, await flickrRow(id));
  } else if (file.startsWith('kv:')) {
    // Asked by place, not by id: the photos around the pin hold it.
    for (const r of await kvAround(p, 300).catch(() => [])) info.set(r.file, r);
  } else {
    const x = (await ask(`${PX}?ids=${id}`)).features?.[0];
    info.set(file, x ? pxRow(x) : null);
  }
}

const meta = await readJson('data/meta.json');
const photos = await readJson('data/photos.json');
const filled = await readJson('seeds/photos/filled.json', {});
const fillReq = await readJson('seeds/photos/request.json', {});
const request = await readJson('seeds/photos/hand/request.json', {});
const places = new Map();
for (const cid of meta.cityOrder) {
  const c = await readJson(`data/cities/${cid}.json`);
  const cityName = c.name.split(' · ')[0];
  places.set(cid, {
    id: cid,
    name: cityName,
    city: cityName,
    country: c.country,
    cid,
    cover: true,
  });
  for (const it of c.items) places.set(it.id, { ...it, city: cityName, country: c.country, cid });
}
// A feel's own picture ("<city>~<tag>", e.g. "sapporo~snow"): for a feel whose places have no
// fitting photo, or only a summer one. src/ideas.js feelPic uses it before any place photo.
const moods = await readJson('data/moods.json');
for (const [cid, m] of Object.entries(moods.cities)) {
  const c = places.get(cid);
  if (!c) continue;
  for (const tag of m.feel)
    places.set(`${cid}~${tag}`, {
      id: `${cid}~${tag}`,
      name: moods.tags[tag]?.label || tag,
      city: c.city,
      country: c.country,
      cid,
      feel: true,
    });
}
const log = [];
const started = Date.now();

// 1. Picks.
const picks = request.picks || {};
let sharp;
// Forty at a time, not one by one.
await imageInfo(Object.values(picks).map((pk) => pk.file));
for (const [id, pk] of Object.entries(picks)) {
  const p = places.get(id);
  if (!p) {
    log.push(`${id}: unknown place`);
    continue;
  }
  if (other(pk.file)) {
    await otherInfo(pk.file, p);
    pk.local = true;
  } else await imageInfo([pk.file]);
  const r = info.get(pk.file);
  if (!r?.thumb || !FREE.test(r.license)) {
    log.push(`${id}: ${pk.file} not usable (${r ? r.license : 'missing'})`);
    continue;
  }
  const entry = {
    ...(r.provider
      ? { id: r.file, title: r.desc || p.name }
      : { id: 'commons:' + r.file, title: r.file.replaceAll(' ', '_'), commonsTitle: r.file }),
    alt:
      pk.alt || (pk.context ? `${pk.caption || p.name} (representative)` : `${p.name}, ${p.city}`),
    url: r.url,
    author: r.author,
    license: r.license,
    licenseUrl: r.licenseUrl,
    provider: r.provider || 'Wikimedia Commons',
    context: !!pk.context,
    ...(pk.note ? { contextNote: pk.note } : {}),
    caption: pk.caption || (p.cover ? r.desc || p.name : p.name),
    data: r.thumb,
  };
  if (pk.local) {
    sharp ||= (await import('sharp')).default;
    const res = await get(r.thumb);
    if (!res) {
      log.push(`${id}: thumb 404 ${r.thumb}`);
      continue;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const out = `images/photos/${id}.webp`;
    const img = await sharp(buf)
      .rotate()
      .resize(960, 960, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 78 })
      .toFile(path.join(root, out));
    entry.changes = 'Resized and converted to WebP; adaptation retains the stated photo licence.';
    entry.data = out;
    log.push(`${id}: saved ${out} ${img.width}x${img.height}`);
  } else log.push(`${id}: ${r.file} (${r.width}x${r.height})`);
  photos[id] = entry;
  if (!p.cover && !p.feel && !pk.local) filled[id] = pk.context ? 'hand-representative' : 'hand';
}
if (Object.keys(picks).length && fillReq.skip) {
  fillReq.skip = fillReq.skip.filter((x) => !picks[x] || !photos[x]);
  await writeJson('seeds/photos/request.json', fillReq);
}
await writeJson('data/photos.json', photos);
await writeJson('seeds/photos/filled.json', filled);

// Check that given photos load (the Eiffel Tower's hotlinked one, say).
for (const id of request.check || []) {
  const d = photos[id]?.data || '';
  const url = d.startsWith('http') ? d : null;
  if (!url) {
    log.push(`check ${id}: local ${d}`);
    continue;
  }
  const res = await fetch(url, { headers: { 'User-Agent': UA } }).catch((e) => ({ status: e }));
  const n = res.ok ? (await res.arrayBuffer()).byteLength : 0;
  log.push(`check ${id}: ${res.status} ${res.headers?.get?.('content-type')} ${n} bytes`);
}

// Every hotlinked photo: does it still load? Ids that fail go to seeds/photos/hand/broken.json,
// so they can be re-picked (the app would show a drawing for them instead).
if (request.checkRemote) {
  const broken = {};
  for (const [id, ph] of Object.entries(photos)) {
    const d = ph?.data || '';
    if (!d.startsWith('http')) continue;
    const res = await get(d, 3).catch((e) => ({ ok: false, status: String(e) }));
    if (!res?.ok) broken[id] = `${res ? res.status : 404} ${d}`;
    else await res.body?.cancel?.();
  }
  await writeJson('seeds/photos/hand/broken.json', broken);
  log.push(`checkRemote: ${Object.keys(broken).length} broken`);
}

// 2. Candidates.
const want =
  request.candidates === 'missing'
    ? [...places.values()].filter((p) => !p.cover && !photos[p.id]).map((p) => p.id)
    : request.candidates || [];
want.unshift(...(request.extraCandidates || []));
const cands = {};

// Does a photo's own text name this venue, in this city?
const words = (t) =>
  String(t || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f’'`]/g, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
const PLAIN = new Set(
  words(
    'the a an of and at by in on for with to de del della di da do du des la le les el los las il lo i y e et und der die das restaurant restaurants restaurante ristorante cafe caffe coffee bar house food foods kitchen branch main original shop shops stall stalls near',
  ),
);
const core = (n) =>
  n
    .replace(/\s*\(.*?\)/g, '')
    .split(/ · |, | \/ /)[0]
    .trim();
const kmApart = (a, b) =>
  Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180)) * 111;
function names(r, p) {
  if (!r?.text) return false;
  const city = words(p.city);
  const has = new Set(words(r.text));
  const all = words(core(p.name));
  const own = all.filter((w) => !PLAIN.has(w) && !city.includes(w));
  const phrase = ` ${words(r.text).join(' ')} `.includes(` ${all.join(' ')} `);
  const named =
    (p.local?.name && r.text.includes(p.local.name)) ||
    (own.join('').length >= 5 ? own.every((w) => has.has(w)) : all.length > 1 && phrase);
  const here = r.at ? kmApart(p, r.at) < 25 : city.some((w) => w.length > 2 && has.has(w));
  return Boolean(named && here);
}
if (request.named) {
  const found = {};
  const end = started + (request.candidates ? 100 : 140) * 60 * 1000;
  for (const id of request.named) {
    const p = places.get(id);
    if (!p) continue;
    if (Date.now() > end) {
      log.push(`${id}: not searched, out of time`);
      continue;
    }
    found[id] = [];
    if (request.openverse) {
      found[id].push(...(await ovSearch(`${core(p.name)} ${p.city}`, 20)));
      await sleep(3000);
    } else
      for (const q of [`${core(p.name)} ${p.city}`, p.local?.name].filter(Boolean))
        found[id].push(...(await search(q, 20)));
  }
  await imageInfo(Object.values(found).flat());
  for (const [id, fs] of Object.entries(found)) {
    const ok = [...new Set(fs)].filter(
      (f) => usable(info.get(f)) && names(info.get(f), places.get(id)),
    );
    if (ok.length) cands[id] = ok.slice(0, 10);
  }
  log.push(`named: ${Object.keys(cands).length} of ${request.named.length} have a named photo`);
}
const extra = request.queries || {};
// A slow day at Commons must not eat the whole run: after 140 minutes of searching, draw what was found
// (the log names the places left for the next run).
const searchEnd = started + 140 * 60 * 1000;
for (const id of want) {
  if (Date.now() > searchEnd) {
    log.push(`${id}: not searched, out of time`);
    continue;
  }
  const p = places.get(id);
  if (!p) continue;
  const quick =
    request.handOnly && extra[id]
      ? extra[id]
      : [...(extra[id] || []), p.wiki && `wiki:${p.wiki}`, `${p.name} ${p.city}`];
  const qs = [
    ...(request.quick ? quick : extra[id] || []),
    `${p.name} ${p.city}`,
    p.local?.name,
    p.wiki && p.wiki !== p.name ? p.wiki : null,
    p.name,
    ...(p.mustOrder || []).slice(0, 2).map((d) => String(d).replace(/\s*\(.*\)$/, '')),
  ]
    .filter((q) => q && (!request.wikiOnly || q.startsWith('wiki:')))
    .filter((q) => !request.quick || quick.includes(q));
  const seen = new Set();
  const found = [];
  // Categories and articles first: Commons' own search is often busy, so it is asked only while
  // there are still few photos to choose from.
  const direct = (q) => /^(cat|wiki):/.test(q);
  for (const q of [...new Set(qs)].sort((a, b) => direct(b) - direct(a))) {
    if (request.quick && found.length >= 12) break;
    for (const f of await search(q, 10)) if (!seen.has(f)) (seen.add(f), found.push(f));
  }
  if (p.lat && !p.cover && !request.wikiOnly && !(request.quick && found.length >= 12))
    for (const f of await near(p, p.kind === 'see' ? 500 : 150))
      if (!seen.has(f)) (seen.add(f), found.push(f));
  await imageInfo(found);
  // Photos that fill the app's 3:2 frame come first.
  const fits = (f) => {
    const { width, height } = info.get(f);
    return width >= 1000 && width / height >= 1.2 && width / height <= 2;
  };
  const free = found.filter((f) => usable(info.get(f)));
  const commons = [...free.filter(fits), ...free.filter((f) => !fits(f))].slice(
    0,
    request.openverse ? 5 : 10,
  );
  const ov = [];
  if (request.openverse)
    for (const q of [
      ...(request.ovQueries?.[id] || []),
      ...(extra[id] || []),
      `${p.name} ${p.city}`,
    ])
      for (const f of await ovSearch(q, 8)) if (!ov.includes(f) && usable(info.get(f))) ov.push(f);
  log.push(`${id}: ${commons.length} Commons, ${ov.length} Openverse`);
  cands[id] = [...commons, ...ov].slice(0, 10);
}
for (const [id, ask] of Object.entries(request.more || {})) {
  const p = places.get(id);
  if (!p) {
    log.push(`${id}: unknown place`);
    continue;
  }
  const found = [];
  for (const q of ask.ov || []) found.push(...(await ovSearch(q, 20)));
  for (const page of ask.flickr || []) {
    const r = await flickrRow(page);
    if (r) (info.set(r.file, r), found.push(r.file));
    await sleep(500);
  }
  if (ask.inat) found.push(...(await inatSearch(p, ask.inat)));
  if (ask.street) found.push(...(await streetSearch(p, ask.street)));
  const free = [...new Set(found)].filter((f) => usable(info.get(f)));
  if (free.length) cands[id] = free.slice(0, 40);
  log.push(`${id}: ${free.length} elsewhere`);
}
if (Object.keys(cands).length) {
  await mkdir(path.join(root, 'seeds/photos/hand/sheets'), { recursive: true });
  const out = {};
  const away = (f, p) =>
    info.get(f).at && p.lat ? `${kmApart(p, info.get(f).at).toFixed(1)} km from the pin` : '';
  for (const [id, fs] of Object.entries(cands))
    out[id] = fs.map((f) =>
      other(f)
        ? `${f} | ${info.get(f).desc} | ${info.get(f).license} | ${info.get(f).author} | ${away(f, places.get(id))} | ${info.get(f).url}`
        : f,
    );
  await writeJson('seeds/photos/hand/candidates.json', out);
  sharp ||= (await import('sharp')).default;
  const esc = (s) =>
    String(s).replace(
      /[&<>"]/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
    );
  const W = 174,
    H = 116,
    PER = 13;
  // Ten photos to a row; a place with more goes on in the next row.
  const all = Object.entries(cands).flatMap(([id, fs]) =>
    Array.from({ length: Math.max(1, Math.ceil(fs.length / 10)) }, (_, i) => [id, i * 10]),
  );
  for (let s = 0; s * PER < all.length; s++) {
    const rows = all.slice(s * PER, s * PER + PER);
    const tiles = [];
    for (const [ri, [id, from]] of rows.entries()) {
      const p = places.get(id);
      const lines = [
        id.slice(0, 30),
        p.name.slice(0, 30),
        `${p.city}, ${p.country}`.slice(0, 30),
        p.kind || 'cover',
        ...(p.mustOrder || []).slice(0, 2).map((d) => String(d).slice(0, 30)),
      ];
      tiles.push({
        input: Buffer.from(
          `<svg width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#222"/>${lines
            .map(
              (l, i) =>
                `<text x="4" y="${16 + i * 16}" font-size="${i === 1 ? 13 : 11}" font-family="sans-serif" fill="${i === 1 ? '#ffd27a' : '#fff'}">${esc(l)}</text>`,
            )
            .join('')}</svg>`,
        ),
        left: 0,
        top: ri * (H + 4),
      });
      // The photo it has now, to compare with.
      const now = photos[id]?.data;
      if (now)
        try {
          const buf = now.startsWith('http')
            ? Buffer.from(
                await (await get(now.replace(/\/\d+px-(?=[^/]*$)/, '/330px-'))).arrayBuffer(),
              )
            : await readFile(path.join(root, now));
          tiles.push({
            input: await sharp(buf).rotate().resize(W, H, { fit: 'cover' }).toBuffer(),
            left: W + 4,
            top: ri * (H + 4),
          });
        } catch (e) {
          console.warn(id, 'now', e.message);
        }
      for (const [ci, f] of cands[id].slice(from, from + 10).entries()) {
        try {
          const r = info.get(f);
          const res = await get(r.sheet || r.thumb.replace(/\/\d+px-/, '/330px-'));
          const img = await sharp(Buffer.from(await res.arrayBuffer()))
            .resize(W, H, { fit: 'contain', background: '#eee' })
            .toBuffer();
          const label = Buffer.from(
            `<svg width="${W}" height="${H}"><rect x="0" y="${H - 18}" width="${W}" height="18" fill="#000" opacity="0.75"/><rect width="20" height="18" fill="#c8501f"/><text x="4" y="13" font-size="12" font-family="sans-serif" fill="#fff">${from + ci + 1}</text><text x="3" y="${H - 5}" font-size="9" font-family="sans-serif" fill="#fff">${esc((other(f) ? r.desc : f).slice(0, 40))}</text></svg>`,
          );
          tiles.push({
            input: await sharp(img)
              .composite([{ input: label }])
              .toBuffer(),
            left: (ci + 2) * (W + 4),
            top: ri * (H + 4),
          });
        } catch (e) {
          console.warn(id, f, e.message);
        }
      }
    }
    await sharp({
      create: {
        width: 12 * (W + 4),
        height: rows.length * (H + 4),
        channels: 3,
        background: '#fff',
      },
    })
      .composite(tiles)
      .jpeg({ quality: 72 })
      .toFile(path.join(root, `seeds/photos/hand/sheets/s${String(s + 1).padStart(3, '0')}.jpg`));
  }
}
// 3. The photos places have now, for checking by eye.
if (request.look?.length) {
  sharp ||= (await import('sharp')).default;
  await mkdir(path.join(root, 'seeds/photos/hand/sheets'), { recursive: true });
  const W = 240,
    H = 160,
    FOOT = 30,
    COLS = 8,
    ROWS = 9;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  for (let s = 0; s * COLS * ROWS < request.look.length; s++) {
    const tiles = [];
    for (const [i, id] of request.look.slice(s * COLS * ROWS, (s + 1) * COLS * ROWS).entries()) {
      const p = places.get(id);
      const ph = photos[id];
      const left = (i % COLS) * (W + 4);
      const top = Math.floor(i / COLS) * (H + FOOT);
      const words = `<svg width="${W}" height="${FOOT}"><text x="2" y="12" font-size="12" font-weight="bold" font-family="sans-serif">${i + 1}. ${esc((p?.name || id).slice(0, 34))}</text><text x="2" y="26" font-size="10" font-family="sans-serif">${ph?.context ? '[stand-in] ' : ''}${esc(`${p?.city || ''} · ${ph?.title || ''}`.slice(0, 44))}</text></svg>`;
      tiles.push({ input: Buffer.from(words), left, top: top + H });
      try {
        const d = ph.data;
        const buf = d.startsWith('http')
          ? Buffer.from(await (await get(d.replace(/\/\d+px-(?=[^/]*$)/, '/330px-'))).arrayBuffer())
          : await readFile(path.join(root, d));
        tiles.push({
          input: await sharp(buf).rotate().resize(W, H, { fit: 'cover' }).toBuffer(),
          left,
          top,
        });
      } catch (e) {
        log.push(`look ${id}: ${e.message}`);
      }
    }
    await sharp({
      create: {
        width: COLS * (W + 4),
        height: ROWS * (H + FOOT),
        channels: 3,
        background: '#fff',
      },
    })
      .composite(tiles)
      .jpeg({ quality: 80 })
      .toFile(
        path.join(root, `seeds/photos/hand/sheets/look${String(s + 1).padStart(2, '0')}.jpg`),
      );
  }
}
await writeFile(path.join(root, 'seeds/photos/hand/log.txt'), log.join('\n') + '\n');
console.log(log.join('\n'));
console.log('candidates for', Object.keys(cands).length);
