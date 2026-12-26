// The hosted build sends the feature code in a few scripts, and a page is drawn once the ones it
// waits for are here (scripts/app-files.mjs). This follows every name the pages use, from function
// to function, and reports a city, a trip or home that reaches something in OWN_FILES or TAP_FILES,
// or one of your own pages that reaches something in TOWN_FILES or TAP_FILES. Part of npm run lint.
// It follows what is written, not what happens: a use behind a check that can't pass yet is
// reported too. Then move the small piece to src/kit.js, or the file to another list.
import { createRequire } from 'node:module';
import { APP_FILES, LATE_FILES, TOWN_FILES, OWN_FILES, TAP_FILES } from './app-files.mjs';

// ESLint's own parser and name finder.
const need = createRequire(createRequire(import.meta.url).resolve('eslint/package.json')),
  espree = need('espree'),
  { analyze } = need('eslint-scope');

export const SHARED = ['updateCounts', 'updateMiniCart', 'pageSettled', 'headerActive', 'tpFirst'];
// Which script each kind of page draws without, where its drawing starts, and where to stop: at
// the drawing of other pages, which wait for their own code.
export const TOWN_DRAW = ['renderExplore', 'renderCity', 'renderMap', 'renderTrip', 'renderShared'];
export const OWN_DRAW = [
  'renderStory',
  'renderMyStory',
  'renderTripStory',
  'renderFeed',
  'renderProfile',
  'renderPassport',
  'renderAccount',
  'renderSignIn',
  'renderJoin',
  'renderWelcome',
];
// These wait for the last script and the town's.
export const TAP_DRAW = [
  'renderGuide',
  'renderBudget',
  'renderChoose',
  'renderBigView',
  'renderDuel',
  'renderCompare',
  'renderWhereTo',
  'renderJourney',
  'renderKinds',
];
// These wait for everything, and redrawing "this page" (tpRedraw) is the page that is open.
export const OTHERS = [
  'route',
  'tpRedraw',
  'drawTrip',
  'renderTripLog',
  'renderGroupPlan',
  'renderSaved',
  'renderCalendar',
  'renderLog',
  'renderCountry',
  'renderWeekend',
  'renderFeel',
];
// Draw a part of one page again, and do nothing when that page is not the one that is open: for
// scripts/code-place.mjs, so a listener that is there on every page doesn't ask for them early.
export const PARTS = ['prRedraw', 'plDraw', 'tlShow', 'qtCard'];
const PAGES = [
  {
    what: 'a city, a trip or home',
    draw: [...TOWN_DRAW, 'drawTrip'],
    stop: [...OWN_DRAW, ...TAP_DRAW],
    not: [...OWN_FILES, ...TAP_FILES],
  },
  {
    what: 'a page of your own',
    draw: OWN_DRAW,
    stop: [...TOWN_DRAW, ...TAP_DRAW],
    not: [...TOWN_FILES, ...TAP_FILES],
  },
  {
    what: 'a page of the last script',
    draw: TAP_DRAW,
    stop: [...TOWN_DRAW, ...OWN_DRAW],
    not: OWN_FILES,
  },
];

export function earlyUses(files) {
  const home = {}, // name: its file
    uses = {}, // name: the names it uses
    out = [];
  const texts = [
    ...files.filter((x) => !APP_FILES.includes(x.f)),
    // The numbered parts read as one file.
    {
      f: 'src/app',
      text: files
        .filter((x) => APP_FILES.includes(x.f))
        .map((x) => x.text)
        .join(''),
    },
  ];
  const atOnce = [],
    taps = [],
    works = new Set(); // functions: these have a stand-in until they come
  for (const { f, text } of texts) {
    const ast = espree.parse(text, { ecmaVersion: 2024, range: true, loc: true }),
      scopes = analyze(ast, { ecmaVersion: 2024 }),
      top = scopes.globalScope,
      parts = ast.body.flatMap((n) =>
        n.type === 'FunctionDeclaration'
          ? [[n.range, n.id.name]]
          : n.type === 'VariableDeclaration'
            ? n.declarations.flatMap((d) => (d.id.name ? [[d.range, d.id.name]] : []))
            : [],
      );
    for (const n of ast.body) if (n.type === 'FunctionDeclaration') works.add(n.id.name);
    for (const [, name] of parts) {
      home[name] = f;
      uses[name] = new Set();
    }
    for (const scope of scopes.scopes)
      for (const r of scope.references) {
        if (r.resolved && r.resolved.scope !== top) continue;
        const { name, range, loc } = r.identifier,
          by = parts.find(([[a, b]]) => a <= range[0] && range[1] <= b)?.[1];
        if (by) uses[by].add(name);
        else if (scope !== top) taps.push([f, loc.start.line, name]);
        if (scope === top) atOnce.push([f, loc.start.line, name]);
      }
  }
  // Read while its own script starts: only the shared one (late.js) is sure to have run by then.
  const groupOf = (f) =>
    TOWN_FILES.includes(f)
      ? 'town'
      : OWN_FILES.includes(f)
        ? 'own'
        : TAP_FILES.includes(f)
          ? 'tap'
          : 'late';
  for (const [f, line, name] of atOnce)
    if (
      LATE_FILES.includes(f) &&
      LATE_FILES.includes(home[name]) &&
      groupOf(home[name]) !== 'late' &&
      groupOf(home[name]) !== groupOf(f)
    )
      out.push(`${f}:${line}  uses ${name} (${home[name]}) as it loads, from another script`);
  // The last script's own tables: only a function has a stand-in, so a named value read by another
  // file breaks whatever tap or drawing gets there first.
  // (The booking reader, src/bookread.js, is fetched by that script itself.)
  for (const [by, names] of Object.entries(uses))
    if (!TAP_FILES.includes(home[by]) && home[by] !== 'src/bookread.js')
      for (const name of names)
        if (TAP_FILES.includes(home[name]) && !works.has(name))
          out.push(`${home[by]}  ${by} uses ${name} (${home[name]}), a value of the last script`);
  // What listens for taps is there on every page, also before your own pages' code.
  for (const [f, line, name] of taps)
    if (
      ['own', 'tap'].includes(groupOf(home[name])) &&
      groupOf(home[name]) !== groupOf(f) &&
      !works.has(name)
    )
      out.push(`${f}:${line}  a tap uses ${name} (${home[name]}), which may not be here yet`);
  for (const { what, draw, stop, not } of PAGES) {
    const roots = [...draw, ...SHARED];
    for (const x of [...roots, ...stop, ...OTHERS])
      if (!home[x]) out.push(`scripts/code-groups.mjs  ${x} is not in the app any more`);
    const from = new Map(roots.map((x) => [x, ''])),
      stops = new Set([...stop, ...OTHERS].filter((x) => !roots.includes(x))),
      todo = [...roots];
    while (todo.length) {
      const x = todo.shift();
      for (const y of uses[x] || [])
        if (home[y] && !from.has(y) && !stops.has(y)) {
          from.set(y, x);
          if (not.includes(home[y])) {
            const way = [];
            for (let z = y; z; z = from.get(z)) way.push(z);
            out.push(
              `${home[y]}  ${y} comes too late for ${what}, drawn before it: ${way.reverse().join(' > ')}`,
            );
          } else todo.push(y);
        }
    }
  }
  return out;
}
