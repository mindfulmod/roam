// How each photo looks, kept in data/photo-look.json so the app can crop around the subject and
// we can find photos too dark or flat to read (AM, Dec 2026: "that northern lights picture is
// very rough, hard to tell what's even in it").
//
//   photos:  { <photo id>: [ratio, focusX, focusY, light, contrast, dark] }   (data/photos.json)
//   gallery: { <Commons file>: [ratio, focusX, focusY, light, contrast, dark] } (data/gallery.json)
//
// focusX/focusY: where the crop should centre, in percent of the photo. sharp's "attention"
// finder (busy, colourful, skin-toned areas) pulled 70% of the way from the plain default
// (50%, 38%), since on its own it sometimes chases a bright sky. light: mean brightness 0-255.
// contrast: spread of brightness (standard deviation). dark: percent of the photo near black.
// Read from a small copy (330 px).
//
// The app's own photos are read from images/photos. Commons photos are fetched, which only works
// where Wikimedia is reachable (GitHub Actions: .github/workflows/photo-look.yml). Photos already
// measured are skipped, so a run can stop and go on later.
//
//   node scripts/photo-look.mjs            local photos, then Commons ones
//   node scripts/photo-look.mjs --local    local photos only
//   node scripts/photo-look.mjs --report   list the darkest and flattest photos (seeds/photos/weak.json)
//
// Needs sharp (npm i --no-save sharp@0.34.3).
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'data/photo-look.json');
const UA = 'TandemRoads/2.0 (https://github.com/mindfulmod/roam)';
const args = process.argv.slice(2);
const readJson = async (p) => JSON.parse(await readFile(path.join(root, p), 'utf8'));
const look = existsSync(OUT) ? JSON.parse(await readFile(OUT, 'utf8')) : {};
look.photos ??= {};
look.gallery ??= {};
const save = () =>
  writeFile(
    OUT,
    JSON.stringify(
      {
        photos: Object.fromEntries(Object.entries(look.photos).sort()),
        gallery: Object.fromEntries(Object.entries(look.gallery).sort()),
      },
      null,
      0,
    ).replace(/\],"/g, '],\n"') + '\n',
  );
const photos = await readJson('data/photos.json');
const gallery = await readJson('data/gallery.json');

if (args.includes('--report')) {
  // Weak: dark and flat (hard to tell what is in it), or nearly all black. A list to look
  // through by eye, not a verdict.
  const all = [
    ...Object.entries(look.photos).map(([k, v]) => ({ kind: 'photo', k, v })),
    ...Object.entries(look.gallery).map(([k, v]) => ({ kind: 'gallery', k, v })),
  ];
  const weak = all
    // A night photo of a lit building or food on black is still clear (bright subject, strong
    // contrast); a faint aurora over a black field is not.
    .filter(({ v }) => (v[3] < 45 && v[4] < 45) || v[5] > 85)
    .sort((a, b) => a.v[3] + a.v[4] - (b.v[3] + b.v[4]))
    .map(({ kind, k, v }) => ({ kind, k, light: v[3], contrast: v[4], dark: v[5] }));
  await writeFile(path.join(root, 'seeds/photos/weak.json'), JSON.stringify(weak, null, 1) + '\n');
  console.log(`${weak.length} weak of ${all.length} photos -> seeds/photos/weak.json`);
  process.exit(0);
}

const sharp = (await import('sharp')).default;
const clamp = (v) => Math.round(Math.max(8, Math.min(92, v)));
async function measure(buf) {
  const img = sharp(buf, { failOn: 'none' }).rotate();
  const m = await img.metadata();
  const w = m.autoOrient?.width || m.width,
    h = m.autoOrient?.height || m.height;
  if (!w || !h) return null;
  const { info } = await sharp(buf, { failOn: 'none' })
    .rotate()
    .resize(160, 160, { fit: 'cover', position: sharp.strategy.attention })
    .toBuffer({ resolveWithObject: true });
  const ax = ((info.attentionX ?? w / 2) / w) * 100,
    ay = ((info.attentionY ?? h * 0.38) / h) * 100;
  // Brightness from a small grey copy (stats() reads the colour channels, not the grey).
  const { data } = await sharp(buf, { failOn: 'none' })
    .rotate()
    .greyscale()
    .resize(64, 64, { fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  let sum = 0,
    sq = 0,
    dark = 0;
  for (const v of data) ((sum += v), (sq += v * v), v < 40 && dark++);
  const mean = sum / data.length;
  return [
    +(w / h).toFixed(3),
    clamp(50 + 0.7 * (ax - 50)),
    clamp(38 + 0.7 * (ay - 38)),
    Math.round(mean),
    Math.round(Math.sqrt(Math.max(0, sq / data.length - mean * mean))),
    Math.round((dark / data.length) * 100),
  ];
}

// The app's own photos.
let n = 0;
for (const [id, p] of Object.entries(photos)) {
  if (look.photos[id] || !/^images\/photos\//.test(p.data || '')) continue;
  const f = path.join(root, p.data);
  if (!existsSync(f)) continue;
  const v = await measure(await readFile(f)).catch(() => null);
  if (v) ((look.photos[id] = v), n++);
}
await save();
console.log(`Local photos measured: ${n}`);
if (args.includes('--local')) process.exit(0);

// Commons photos, fetched politely (one at a time, backing off when asked).
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lastAt = 0;
async function fetchImg(url, tries = 5) {
  for (let i = 1; ; i++) {
    const wait = lastAt + 120 - Date.now();
    if (wait > 0) await sleep(wait);
    lastAt = Date.now();
    const res = await fetch(url, { headers: { 'User-Agent': UA } }).catch(() => null);
    if (res?.ok) return Buffer.from(await res.arrayBuffer());
    if (res?.status === 404 || i >= tries) return null;
    const ra = Number(res?.headers.get('retry-after'));
    await sleep(ra > 0 ? ra * 1000 : 1000 * 2 ** i);
  }
}
const enc = (f) =>
  encodeURIComponent(f.replace(/ /g, '_')).replace(
    /[!'()*]/g,
    (ch) => '%' + ch.charCodeAt(0).toString(16).toUpperCase(),
  );
const jobs = [];
for (const [id, p] of Object.entries(photos)) {
  if (look.photos[id]) continue;
  const m =
    /^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons\/thumb\/([0-9a-f])\/(\1[0-9a-f])\/([^/]+)\/960px-\3$/.exec(
      (p.data || '').replace(/\?.*$/, ''),
    );
  // Hotlinks are stored on either Wikimedia host; thumbnails are fetched from upload.
  if (m)
    jobs.push([
      'photos',
      id,
      `https://upload.wikimedia.org/wikipedia/commons/thumb/${m[1]}/${m[2]}/${m[3]}/330px-${m[3]}`,
    ]);
}
const seen = new Set();
for (const list of Object.values(gallery))
  for (const [f, hh] of list) {
    if (look.gallery[f] || seen.has(f)) continue;
    seen.add(f);
    const e = enc(f);
    jobs.push([
      'gallery',
      f,
      `https://upload.wikimedia.org/wikipedia/commons/thumb/${hh[0]}/${hh}/${e}/330px-${e}`,
    ]);
  }
console.log(`Commons photos to measure: ${jobs.length}`);
const stopAt = Date.now() + (Number(process.env.LOOK_MINUTES) || 150) * 60e3;
let done = 0,
  failed = 0;
for (const [kind, key, url] of jobs) {
  if (Date.now() > stopAt) break;
  const buf = await fetchImg(url);
  const v = buf && (await measure(buf).catch(() => null));
  if (v) look[kind][key] = v;
  else failed++;
  if (++done % 250 === 0) {
    await save();
    console.log(`${done} / ${jobs.length} (${failed} failed)`);
  }
}
await save();
console.log(`Commons measured: ${done - failed}, failed ${failed}, left ${jobs.length - done}`);
