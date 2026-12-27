// Lints the app as the browser runs it: every script file joined in build order into one
// scope, so a name used in one file and defined in another is fine, and a typo or a leftover
// is caught. Problems are reported against the original file and line.
//   node scripts/lint.mjs        (also run by npm test and on every pull request)
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import globals from 'globals';
import { SCRIPT_FILES } from './app-files.mjs';
import { earlyUses } from './code-groups.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rules = {
  'no-undef': 'error',
  'no-unused-vars': ['error', { vars: 'all', args: 'none', caughtErrors: 'none' }],
  'no-redeclare': ['error', { builtinGlobals: false }],
  'no-dupe-keys': 'error',
  'no-duplicate-case': 'error',
  'no-unreachable': 'error',
  'no-self-assign': 'error',
  'no-const-assign': 'error',
  'no-unsafe-finally': 'error',
  'no-cond-assign': ['error', 'except-parens'],
  'use-isnan': 'error',
  'valid-typeof': 'error',
};
const lint = (sourceType, extra) =>
  new ESLint({
    overrideConfigFile: true,
    overrideConfig: {
      languageOptions: { ecmaVersion: 2024, sourceType, globals: { ...globals.browser, ...extra } },
      rules,
    },
  });

// The app: one joined script. Leaflet (L), the data (DATA) and the names of the skyline and map
// library files (SKY_FILE, MARKS_FILE, KEEP_FILE, LEAFLET_FILE, LATE_FILE) come before it in the build.
const files = await Promise.all(
  SCRIPT_FILES.map(async (f) => ({ f, text: await readFile(path.join(root, f), 'utf8') })),
);
const starts = [];
let joined = '';
for (const { f, text } of files) {
  starts.push({ f, line: joined.split('\n').length });
  joined += text.endsWith('\n') ? text : text + '\n';
}
const where = (line) => {
  const s = starts.findLast((x) => x.line <= line);
  return `${s.f}:${line - s.line + 1}`;
};
const out = [];
const [app] = await lint('script', {
  L: 'readonly',
  DATA: 'readonly',
  SKY_FILE: 'readonly',
  MARKS_FILE: 'readonly',
  KEEP_FILE: 'readonly',
  LEAFLET_FILE: 'readonly',
  LATE_FILE: 'readonly',
  TOWN_FILE: 'readonly',
  CITY_FILE: 'readonly',
  TRIP_FILE: 'readonly',
  ACT_FILE: 'readonly',
  OWN_FILE: 'readonly',
  TAP_FILE: 'readonly',
  LAND: 'readonly',
  LAND_FROM: 'readonly',
  LAND_INK: 'readonly',
  STAY_CITIES: 'readonly',
  WARM_HI: 'readonly',
  ADVISED: 'readonly',
  WEEKEND: 'readonly',
  WAY_WORDS: 'readonly',
  SENIOR: 'readonly',
  TEEN: 'readonly',
  CHAIR: 'readonly',
  EASY_ENTRY: 'readonly',
  HEIGHT_LOWER: 'readonly',
  HEIGHT_SRC: 'readonly',
  RIDE_SRC: 'readonly',
  MEDS: 'readonly',
  SLEEP: 'readonly',
  ROOM: 'readonly',
  WASH: 'readonly',
  BUGS: 'readonly',
  AIR: 'readonly',
  LGBTQ: 'readonly',
  DRINK: 'readonly',
  SMOKE: 'readonly',
  DRONE: 'readonly',
  BAG: 'readonly',
  WILD: 'readonly',
  STRIKE: 'readonly',
  HOURS: 'readonly',
  CARE: 'readonly',
  POLLEN: 'readonly',
  QUAKE: 'readonly',
  BEACH: 'readonly',
}).lintText(joined);
for (const m of app.messages) out.push(`${where(m.line)}  ${m.message} (${m.ruleId})`);
// A page drawn before the script that holds something it uses (scripts/app-files.mjs).
out.push(...earlyUses(files));
// The offline helper runs on its own, as a service worker.
const [sw] = await lint('script', { ...globals.serviceworker, __CORE__: 'readonly' }).lintFiles([
  path.join(root, 'src/sw.js'),
]);
for (const m of sw.messages) out.push(`src/sw.js:${m.line}  ${m.message} (${m.ruleId})`);

// iPhones on iOS 16.0 to 16.3 can't read a search pattern that looks behind itself, and one of them
// stops the whole file it is in, so nothing on the page works.
for (const f of SCRIPT_FILES) {
  const text = await readFile(path.join(root, f), 'utf8');
  if (/\(\?<[=!]/.test(text))
    out.push(`${f}  (?<= or (?<! in a pattern: older iPhones can't run it`);
}

// Two animations with one name: the later file wins everywhere, so the first thing plays the wrong
// one (the story's route dots faded away with the heart's pop).
const moves = new Map();
for (const f of (await readdir(path.join(root, 'src'))).filter((x) => x.endsWith('.css'))) {
  const css = await readFile(path.join(root, 'src', f), 'utf8');
  for (const [, name] of css.matchAll(/@keyframes\s+([\w-]+)/g)) {
    if (moves.has(name)) out.push(`src/${f}  @keyframes ${name} is also in src/${moves.get(name)}`);
    moves.set(name, f);
  }
}

for (const line of out) console.log(line);
console.log(`${SCRIPT_FILES.length + 1} files linted, ${out.length} problems`);
if (out.length) process.exit(1);
