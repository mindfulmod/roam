// Small copies of the app's own photos (images/photos/*.webp), 480 px wide, for cards and tiles
// on phones: a city card or mood tile needs a quarter of the pixels of the 960 px original.
// Writes .cache/photos-480/<name>.webp plus a list of which original each one was made from (and
// its width), so a later run only redoes photos that changed. The deploy (.github/workflows/pages.yml) runs it
// before the build; scripts/build.mjs copies the copies into dist/ and tells the app which exist.
// Needs sharp (npm i --no-save sharp@0.34.3). Without it, the site simply uses the originals.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'images/photos'),
  out = path.join(root, '.cache/photos-480'),
  listFile = path.join(out, 'made-from.json');
const sharp = (await import('sharp')).default;
await mkdir(out, { recursive: true });
const made = await readFile(listFile, 'utf8')
  .then(JSON.parse)
  .catch(() => ({}));
const names = (await readdir(src)).filter((f) => f.endsWith('.webp'));
let n = 0;
for (const f of names) {
  const buf = await readFile(path.join(src, f)),
    sum = createHash('sha256').update(buf).digest('hex').slice(0, 16);
  if (made[f]?.[0] === sum) continue;
  const { width } = await sharp(buf).metadata();
  // Originals that are already small need no copy.
  if (width > 560)
    await writeFile(
      path.join(out, f),
      await sharp(buf).resize({ width: 480 }).webp({ quality: 74 }).toBuffer(),
    );
  else await rm(path.join(out, f), { force: true });
  made[f] = [sum, width];
  n++;
}
for (const f of Object.keys(made))
  if (!names.includes(f)) {
    delete made[f];
    await rm(path.join(out, f), { force: true });
  }
await writeFile(listFile, JSON.stringify(made));
console.log(`Small photos: ${n} made, ${names.length - n} already there`);
