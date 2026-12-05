// Re-saves the guide's own photo copies (images/photos/*.webp) whole. Earlier tools saved them
// cut to a fixed 3:2 frame (960x640 from Commons, 639x426 from Pexels), which chopped tall
// subjects like the Eiffel Tower. This fetches each original again and keeps its real shape,
// at most 960 px on its longer side. Copies already whole are left alone.
// Needs the network (run in Actions: .github/workflows/uncrop-photos.yml) and sharp.
// `node scripts/uncrop-photos.mjs [--limit N]`
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'TandemRoads/2.0 (https://github.com/mindfulmod/roam)';
const MAX = 960;
const limit = Number(process.argv[process.argv.indexOf('--limit') + 1]) || Infinity;
const sharp = (await import('sharp')).default;
const photos = JSON.parse(await readFile(path.join(root, 'data/photos.json'), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, tries = 4) {
  for (let i = 0; ; i++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } }).catch((e) => ({
      ok: false,
      status: String(e),
    }));
    if (res.ok) return res;
    if (i >= tries) throw Error(`${res.status} ${url}`);
    await sleep(1500 * 2 ** i);
  }
}

// Commons: the original's address at a usable width, 50 files per question.
async function commonsThumbs(titles) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const q = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      prop: 'imageinfo',
      iiprop: 'url|size',
      iiurlwidth: '1280',
      titles: titles
        .slice(i, i + 50)
        .map((t) => 'File:' + t.replace(/_/g, ' '))
        .join('|'),
    });
    const d = await (await get('https://commons.wikimedia.org/w/api.php?' + q)).json();
    const norm = new Map((d.query.normalized || []).map((n) => [n.to, n.from]));
    for (const p of d.query.pages || []) {
      const ii = p.imageinfo?.[0];
      if (!ii) continue;
      const asked = (norm.get(p.title) || p.title).replace(/^File:/, '');
      out.set(asked.replace(/ /g, '_'), { url: ii.thumburl || ii.url, w: ii.width, h: ii.height });
    }
    await sleep(300);
  }
  return out;
}

const local = Object.entries(photos).filter(([, p]) =>
  String(p.data || '').startsWith('images/photos/'),
);
const commonsTitle = (p) =>
  p.title && /commons\.wikimedia\.org/.test(p.url || '')
    ? p.title
    : decodeURIComponent((p.url || '').match(/\/wiki\/File:([^?#]+)/)?.[1] || '');
const titles = local.map(([, p]) => commonsTitle(p)).filter(Boolean);
const thumbs = await commonsThumbs([...new Set(titles.map((t) => t.replace(/ /g, '_')))]);

const report = { whole: 0, redone: 0, failed: [], skipped: [] };
let n = 0;
for (const [id, p] of local) {
  if (n >= limit) break;
  const file = path.join(root, p.data);
  let meta;
  try {
    meta = await sharp(file).metadata();
  } catch {
    report.failed.push(`${id}: no local file`);
    continue;
  }
  let src = null,
    ow = 0,
    oh = 0;
  const t = commonsTitle(p).replace(/ /g, '_');
  if (t && thumbs.has(t)) ({ url: src, w: ow, h: oh } = thumbs.get(t));
  else if (/pexels\.com/.test(p.url || '') && /^\d+$/.test(p.id || '')) {
    src = `https://images.pexels.com/photos/${p.id}/pexels-photo-${p.id}.jpeg?auto=compress&cs=tinysrgb&w=1280`;
  }
  if (!src) {
    report.skipped.push(`${id}: no original found`);
    continue;
  }
  // Commons tells the original's shape up front, so a copy that already matches is skipped
  // without a download.
  if (ow && oh && Math.abs(ow / oh - meta.width / meta.height) / (ow / oh) < 0.02) {
    report.whole++;
    continue;
  }
  n++;
  try {
    const buf = Buffer.from(await (await get(src)).arrayBuffer());
    const im = sharp(buf).rotate();
    const m = await im.metadata();
    const r = m.width / m.height;
    if (Math.abs(r - meta.width / meta.height) / r < 0.02) {
      report.whole++;
      continue;
    }
    const out = await im
      .resize(MAX, MAX, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    await writeFile(file, out);
    report.redone++;
  } catch (e) {
    report.failed.push(`${id}: ${e.message}`);
  }
  await sleep(150);
}
const text = `Uncrop photos ${new Date().toISOString().slice(0, 10)}\nalready whole: ${report.whole}\nre-saved whole: ${report.redone}\nskipped: ${report.skipped.length}\n${report.skipped.join('\n')}\nfailed: ${report.failed.length}\n${report.failed.join('\n')}\n`;
await writeFile(path.join(root, 'seeds/photos/uncrop-report.txt'), text);
console.log(text);
