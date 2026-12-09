// Small copies of the app's own photos (images/photos/*.webp), 480 px wide, for cards and tiles
// on phones: a city card or mood tile needs a quarter of the pixels of the 960 px original.
// Writes .cache/photos-480/<name>.webp plus a list of which original each one was made from (and
// its width), so a later run only redoes photos that changed. The deploy (.github/workflows/pages.yml) runs it
// before the build; scripts/build.mjs copies the copies into dist/ and tells the app which exist.
// It also makes 120 px copies in .cache/photos-480/t/ for the round photo pins on city maps.
// Needs sharp (npm i --no-save sharp@0.34.3). Without it, the site simply uses the originals.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'images/photos'),
  out = path.join(root, '.cache/photos-480'),
  listFile = path.join(out, 'made-from.json');
const sharp = (await import('sharp')).default;
const tiny = path.join(out, 't');
await mkdir(tiny, { recursive: true });
const made = await readFile(listFile, 'utf8')
  .then(JSON.parse)
  .catch(() => ({}));
const names = (await readdir(src)).filter((f) => f.endsWith('.webp'));
let n = 0;
for (const f of names) {
  const buf = await readFile(path.join(src, f)),
    sum = createHash('sha256').update(buf).digest('hex').slice(0, 16);
  const tinyFile = path.join(tiny, f);
  if (made[f]?.[0] === sum && existsSync(tinyFile)) continue;
  await writeFile(
    tinyFile,
    await sharp(buf)
      .resize({ width: 120, height: 120, fit: 'cover' })
      .webp({ quality: 70 })
      .toBuffer(),
  );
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
    await rm(path.join(tiny, f), { force: true });
  }
await writeFile(listFile, JSON.stringify(made));
console.log(`Small photos: ${n} made, ${names.length - n} already there`);
