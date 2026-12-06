// Fills data/tz.json: the time zone (IANA name) of each city and home city, from its pin, for
// the body clock helper (src/jetlag.js). Only cities without one are looked up, so a hand fix
// stays. Needs the lookup table once: npm i --no-save @photostructure/tz-lookup
//   node scripts/city-tz.mjs
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'data/tz.json');
const { default: tzOf } = await import('@photostructure/tz-lookup').catch(() => {
  console.error('Run: npm i --no-save @photostructure/tz-lookup');
  process.exit(1);
});
const out = JSON.parse(await readFile(file, 'utf8').catch(() => '{}'));
out.source ??= 'Time zone boundaries (timezone-boundary-builder via @photostructure/tz-lookup)';
out.cities ??= {};
out.origins ??= {};
for (const f of (await readdir(path.join(root, 'data/cities'))).sort()) {
  const c = JSON.parse(await readFile(path.join(root, 'data/cities', f), 'utf8'));
  out.cities[c.id] ??= tzOf(c.lat, c.lon);
}
const costs = JSON.parse(await readFile(path.join(root, 'data/costs.json'), 'utf8'));
for (const o of costs.origins) out.origins[o.id] ??= tzOf(o.lat, o.lon);
const sort = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
await writeFile(
  file,
  JSON.stringify({ ...out, cities: sort(out.cities), origins: sort(out.origins) }, null, 2) + '\n',
);
console.log(
  `${Object.keys(out.cities).length} cities, ${Object.keys(out.origins).length} home cities`,
);
