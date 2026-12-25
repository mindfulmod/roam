// Runs the browser and data tests on the built app (dist/).
//   node scripts/test.mjs               every test
//   node scripts/test.mjs --shard=2/4   the second of four shares, one per machine in GitHub Actions
//   node scripts/test.mjs --list=4      how four shares would be made up, without running anything
// Files are shared out by how long they take (tests/times.json, seconds in GitHub Actions; a file
// not listed counts as a middling one, so a new test needs nothing here). Every file is in exactly
// one share, whatever the list says: tests/shares.test.mjs checks it.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const partsDir = path.join(root, '.cache/test-parts');

// Files too long for one machine to run in one go, and how many parts each is run in. Their tests
// must not lean on each other, and they take `test` from tests/part.mjs.
export const SPLIT = { 'app.test.mjs': 4, 'a11y.test.mjs': 4 };

// Everything there is to run: a whole file, or one part of a long one.
export function units() {
  const times = JSON.parse(readFileSync(path.join(root, 'tests/times.json'), 'utf8'));
  const all = Object.values(times).sort((a, b) => a - b);
  const middling = all[all.length >> 1];
  return readdirSync(path.join(root, 'tests'))
    .filter((f) => f.endsWith('.test.mjs'))
    .sort()
    .flatMap((file) => {
      const parts = SPLIT[file] || 1;
      const seconds = (times[file] ?? middling) / parts;
      return Array.from({ length: parts }, (_, i) => ({ file, part: i + 1, parts, seconds }));
    });
}

// The longest first, each to the share with the least to do so far.
export function shares(n) {
  const out = Array.from({ length: n }, () => ({ seconds: 0, units: [] }));
  for (const u of units().sort((a, b) => b.seconds - a.seconds)) {
    const least = out.reduce((a, b) => (b.seconds < a.seconds ? b : a));
    least.units.push(u);
    least.seconds += u.seconds;
  }
  return out;
}

// One part of a long file is a small file of its own that says which part, then opens the long one.
function toFile({ file, part, parts }) {
  const full = path.join(root, 'tests', file);
  if (parts === 1) return full;
  const name = path.join(partsDir, file.replace('.test.mjs', `-${part}of${parts}.test.mjs`));
  writeFileSync(
    name,
    `process.env.TEST_PART = '${part}/${parts}';\nawait import('${pathToFileURL(full)}');\n`,
  );
  return name;
}

function main() {
  const arg = (name) =>
    process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const list = Number(arg('list'));
  if (list) {
    for (const [i, s] of shares(list).entries())
      console.log(
        `${i + 1}/${list}: ${Math.round(s.seconds)} s\n  ` +
          s.units
            .map((u) => u.file.replace('.test.mjs', '') + (u.parts > 1 ? `-${u.part}` : ''))
            .join(' '),
      );
    return 0;
  }
  const [i, n] = (arg('shard') || '1/1').split('/').map(Number);
  if (!(n >= 1 && i >= 1 && i <= n)) throw new Error('--shard wants a share, like 2/4');
  rmSync(partsDir, { recursive: true, force: true });
  mkdirSync(partsDir, { recursive: true });
  const files = shares(n)[i - 1].units.map(toFile);
  console.log(`Share ${i} of ${n}: ${files.length} files`);
  const run = spawnSync(
    process.execPath,
    [
      '--test',
      // One that hangs is named and fails, instead of holding its machine until the job is cut off.
      '--test-timeout=240000',
      '--test-reporter=spec',
      '--test-reporter-destination=stdout',
      `--test-reporter=${pathToFileURL(path.join(root, 'tests/report.mjs'))}`,
      '--test-reporter-destination=stdout',
      ...files,
    ],
    { cwd: root, stdio: 'inherit' },
  );
  return run.status ?? 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main();
