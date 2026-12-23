// Real photos for the everyday dishes in Read the menu (data/menu.json, src/menu.js), and the
// sources to fact-check its words and dishes. Wikimedia is not reachable from every dev
// environment, so this runs in Actions (.github/workflows/dish-photos.yml), driven by
// seeds/dishes/request.json:
//
//   1. "facts": true writes seeds/dishes/facts.json: for each dish, the English Wikipedia lead
//      (title from "wiki" below) and, for each menu word, its Wiktionary English senses.
//   2. "candidates": { slug: { wiki, queries? } } draws numbered contact sheets
//      (seeds/dishes/sheets, delete before merging): the Wikipedia lead photo first, then Commons
//      search hits, so a person can pick by eye.
//   3. "picks": { slug: { file, caption? } } saves a whole copy (longer side at most 480 px) to
//      images/dishes/<slug>.webp and its credits to data/dish-photos.json.
//
// A dish's slug is dishSlug(country, latin || local), as build.mjs makes it.
//
//   node scripts/dish-photos.mjs
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dishSlug } from './dish-slug.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'TandemRoads/2.0 (https://github.com/mindfulmod/roam)';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const WP = 'https://en.wikipedia.org/w/api.php';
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
const strip = (h, n = 90) =>
  String(h || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n);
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
    await sleep(ra > 0 ? ra * 1000 : 1500 * 2 ** i);
  }
}
const api = async (base, params) =>
  (
    await get(base + '?' + new URLSearchParams({ format: 'json', formatversion: '2', ...params }))
  )?.json();

const FREE = /^(CC BY|CC0|Public domain|PD|Attribution)/i;
const BAD =
  /(map|logo|flag|icon|diagram|locator|symbol|emblem|signature|chart|graph|banknote|poster|\.svg$|\.gif$|\.tif)/i;
const info = new Map();
async function imageInfo(files) {
  const todo = [...new Set(files.filter((f) => f && !info.has(f)))];
  for (let i = 0; i < todo.length; i += 40) {
    const batch = todo.slice(i, i + 40);
    const j = await api(COMMONS, {
      action: 'query',
      prop: 'imageinfo',
      iiprop: 'url|size|mime|extmetadata',
      iiurlwidth: '640',
      iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|ImageDescription|ObjectName',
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
  r.width >= 400 &&
  r.width / r.height >= 0.6 &&
  r.width / r.height <= 2.2;
async function search(q, n = 12) {
  const j = await api(COMMONS, {
    action: 'query',
    list: 'search',
    srsearch: q + ' filetype:bitmap',
    srnamespace: '6',
    srlimit: String(n),
  }).catch(() => null);
  return (j?.query?.search || []).map((x) => x.title.replace(/^File:/, ''));
}
// The article's lead text and its lead photo (a Commons file, when it is one).
async function wiki(title) {
  const j = await api(WP, {
    action: 'query',
    prop: 'extracts|pageimages',
    exintro: '1',
    explaintext: '1',
    piprop: 'name',
    redirects: '1',
    titles: title,
  }).catch(() => null);
  const p = j?.query?.pages?.[0];
  return p && !p.missing
    ? { title: p.title, lead: strip(p.extract, 900), image: p.pageimage }
    : null;
}

const menu = await readJson('data/menu.json');
const shots = await readJson('data/dish-photos.json', {});
const request = await readJson('seeds/dishes/request.json', {});
const dishes = new Map();
for (const [country, m] of Object.entries(menu.countries))
  for (const d of m.dishes) dishes.set(dishSlug(country, d[1] || d[0]), { country, d });
// Safe picks for diets (countries[*].safe.dishes) share the same photos when a dish is in both.
const safeOnly = new Set();
for (const [country, m] of Object.entries(menu.countries))
  for (const d of m.safe?.dishes || []) {
    const slug = dishSlug(country, d[1] || d[0]);
    if (!dishes.has(slug)) {
      dishes.set(slug, { country, d });
      safeOnly.add(slug);
    }
  }

// Wiktionary senses for a word in a language ('no entry' when it has none).
async function define(code, v) {
  // Menus write words capitalised; Wiktionary keeps most words lower case.
  let j = null;
  for (const t of [...new Set([v, v.toLowerCase()])]) {
    const res = await get(
      'https://en.wiktionary.org/api/rest_v1/page/definition/' + encodeURIComponent(t),
      2,
    ).catch(() => null);
    j = await res?.json().catch(() => null);
    if (j && Object.keys(j).some((k) => k === code.split('-')[0])) break;
  }
  const senses = Object.values(j || {})
    .flat()
    .filter((x) => x?.definitions)
    .map((x) => ({
      lang: x.language,
      pos: x.partOfSpeech,
      defs: x.definitions.slice(0, 3).map((y) => strip(y.definition, 120)),
    }));
  return senses.length ? senses : 'no entry';
}
const log = [];
await mkdir(path.join(root, 'seeds/dishes'), { recursive: true });

// 1. Facts.
if (request.facts) {
  const facts = { dishes: {}, words: {} };
  // "facts": "safe" looks up only the safe picks that are not everyday dishes too.
  // "facts": "ask" looks up only the "words" list below.
  const pick = ['words', 'ask'].includes(request.facts)
      ? []
      : [...dishes].filter(([s]) => request.facts !== 'safe' || safeOnly.has(s));
  for (const [slug, { country, d }] of pick) {
    const t = request.candidates?.[slug]?.wiki || request.wiki?.[slug] || d[1] || d[0];
    facts.dishes[slug] = { country, dish: d, wiki: await wiki(t) };
  }
  for (const [code, l] of Object.entries(['safe', 'ask'].includes(request.facts) ? {} : menu.langs))
    for (const [k, w] of Object.entries(l)) {
      if (k === 'note') continue;
      for (const v of w[0].split(' · ')) facts.words[`${code}.${k}: ${v}`] = await define(code, v);
    }
  // "words": [[langCode, word], ...] looks up any other words, such as the safe picks' ask words.
  for (const [code, v] of request.words || []) facts.words[`${code}: ${v}`] = await define(code, v);
  await writeJson('seeds/dishes/facts.json', facts);
  log.push(`facts: ${dishes.size} dishes`);
}

// 2. Candidates.
const cands = {};
for (const [slug, c] of Object.entries(request.candidates || {})) {
  if (!dishes.has(slug)) {
    log.push(`${slug}: unknown dish`);
    continue;
  }
  const { d } = dishes.get(slug);
  const w = c.wiki ? await wiki(c.wiki) : null;
  const found = [];
  if (w?.image) found.push(w.image);
  for (const q of [...(c.queries || []), d[1] || d[0], c.wiki].filter(Boolean))
    for (const f of await search(q, 12)) if (!found.includes(f)) found.push(f);
  await imageInfo(found);
  cands[slug] = found.filter((f) => usable(info.get(f))).slice(0, 10);
  log.push(`${slug}: ${cands[slug].length} candidates (lead ${w?.image || 'none'})`);
}
if (Object.keys(cands).length) {
  const sharp = (await import('sharp')).default;
  await mkdir(path.join(root, 'seeds/dishes/sheets'), { recursive: true });
  await writeJson('seeds/dishes/candidates.json', cands);
  const esc = (s) =>
    String(s).replace(
      /[&<>"]/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
    );
  const W = 190,
    H = 140,
    PER = 8;
  const ids = Object.keys(cands);
  for (let s = 0; s * PER < ids.length; s++) {
    const tiles = [];
    for (const [ri, slug] of ids.slice(s * PER, s * PER + PER).entries()) {
      const { country, d } = dishes.get(slug);
      const lines = [slug.slice(0, 30), d[1] || d[0], country, d[2].slice(0, 30), d[2].slice(30)];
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
      for (const [ci, f] of cands[slug].entries()) {
        try {
          const r = info.get(f);
          const res = await get(r.thumb.replace(/\/\d+px-/, '/330px-'));
          const img = await sharp(Buffer.from(await res.arrayBuffer()))
            .resize(W, H, { fit: 'contain', background: '#eee' })
            .toBuffer();
          const label = Buffer.from(
            `<svg width="${W}" height="${H}"><rect x="0" y="${H - 18}" width="${W}" height="18" fill="#000" opacity="0.75"/><rect width="20" height="18" fill="#c8501f"/><text x="4" y="13" font-size="12" font-family="sans-serif" fill="#fff">${ci + 1}</text><text x="3" y="${H - 5}" font-size="9" font-family="sans-serif" fill="#fff">${esc(f.slice(0, 40))}</text></svg>`,
          );
          tiles.push({
            input: await sharp(img)
              .composite([{ input: label }])
              .toBuffer(),
            left: (ci + 1) * (W + 4),
            top: ri * (H + 4),
          });
        } catch (e) {
          console.warn(slug, f, e.message);
        }
      }
    }
    await sharp({
      create: {
        width: 11 * (W + 4),
        height: Math.min(PER, ids.length - s * PER) * (H + 4),
        channels: 3,
        background: '#fff',
      },
    })
      .composite(tiles)
      .jpeg({ quality: 72 })
      .toFile(path.join(root, `seeds/dishes/sheets/s${String(s + 1).padStart(2, '0')}.jpg`));
  }
}

// 3. Picks.
const picks = request.picks || {};
if (Object.keys(picks).length) {
  const sharp = (await import('sharp')).default;
  await mkdir(path.join(root, 'images/dishes'), { recursive: true });
  await imageInfo(Object.values(picks).map((p) => p.file));
  for (const [slug, pk] of Object.entries(picks)) {
    const r = info.get(pk.file);
    if (!dishes.has(slug) || !r?.thumb || !FREE.test(r.license)) {
      log.push(`${slug}: ${pk.file} not usable (${r ? r.license : 'missing'})`);
      continue;
    }
    const res = await get(r.thumb);
    if (!res) {
      log.push(`${slug}: thumb 404`);
      continue;
    }
    const out = `images/dishes/${slug}.webp`;
    const img = await sharp(Buffer.from(await res.arrayBuffer()))
      .rotate()
      .resize(480, 480, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 74 })
      .toFile(path.join(root, out));
    shots[slug] = {
      data: out,
      w: img.width,
      h: img.height,
      title: r.file,
      url: r.url,
      author: r.author,
      license: r.license,
      licenseUrl: r.licenseUrl,
      provider: 'Wikimedia Commons',
      changes: 'Resized and converted to WebP; adaptation retains the stated photo licence.',
    };
    log.push(`${slug}: saved ${out} ${img.width}x${img.height}`);
  }
  const sorted = Object.fromEntries(Object.entries(shots).sort(([a], [b]) => a.localeCompare(b)));
  await writeJson('data/dish-photos.json', sorted);
}
await writeFile(path.join(root, 'seeds/dishes/log.txt'), log.join('\n') + '\n');
console.log(log.join('\n'));
