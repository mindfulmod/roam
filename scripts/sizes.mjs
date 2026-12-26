// How much each kind of page waits for on a first visit, against what it may.
//   node scripts/sizes.mjs     prints it for the build in dist/ (after npm run build)
// Checked by tests/speed.test.mjs, on every pull request and before every deploy.
//
// Two pull requests can each fit on their own and be too much together, which nobody would see
// until the deploy of main stopped. So everywhere but on main a limit is reached a little early
// (`spare`): what a few merges at once add still fits.
import zlib from 'node:zlib';
import path from 'node:path';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// kB, as sent. `parts` are the hosted files' names before their hash.
export const LIMITS = [
  { what: 'the page itself', parts: ['index.html'], most: 60, spare: 1 },
  { what: 'the app every page starts with', parts: ['app'], most: 150, spare: 3 },
  { what: 'code for a city', parts: ['late', 'town', 'city'], most: 400, spare: 10 },
  { what: 'code for the trip page', parts: ['late', 'town', 'trip'], most: 460, spare: 10 },
  { what: 'code for Feed and stories', parts: ['late', 'own'], most: 350, spare: 10 },
  // Until all of this is here, a tap waits (heldTaps in src/app/01-core.js).
  {
    what: 'code before every tap answers',
    parts: ['late', 'town', 'city', 'trip', 'act'],
    most: 600,
    spare: 15,
  },
];

export async function sizes({ main = process.env.GITHUB_REF_NAME === 'main' } = {}) {
  const dist = path.join(root, 'dist'),
    names = await readdir(dist),
    size = {};
  for (const part of new Set(LIMITS.flatMap((l) => l.parts))) {
    const name = names.find((n) =>
      part.includes('.') ? n === part : new RegExp(`^${part}\\.[0-9a-f]+\\.js$`).test(n),
    );
    size[part] = zlib.gzipSync(await readFile(path.join(dist, name))).length / 1024;
  }
  return LIMITS.map(({ what, parts, most, spare }) => {
    const kB = parts.reduce((n, p) => n + size[p], 0),
      may = main ? most : most - spare;
    return { what, parts, most, may, kB: Math.round(kB * 10) / 10, fits: kB < may };
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  for (const { what, parts, kB, may, fits } of await sizes())
    console.log(
      `${fits ? '  ' : '! '}${what}: ${kB} of ${may} kB (${parts.join(' + ')}), room for ${Math.round(may - kB)}`,
    );
