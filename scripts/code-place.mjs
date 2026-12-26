// Which script each piece of the shared code travels in, worked out by the build, so a new feature
// never has to be moved by hand to make room.
//
// One file often holds a card for the city page, a row for the trip page and a sheet that only a
// tap opens. Drawing a page follows a trail of names, from function to function; this walks that
// trail from every page and puts each top-level piece (a function, a table) of CORE_FILES and
// TOWN_FILES in the last script that is still in time for all that use it:
//   - city.js: only a city page draws with it
//   - trip.js: only the trip page draws with it
//   - act.js: no page draws with it, only a tap (or a page that waits for everything) uses it
//   - otherwise it stays in its file's own script, late.js or town.js
// A page is drawn once its own scripts are here (pageCodeDone in src/app/01-core.js), and the rest
// follows at once. The taps people make first (FIRST_TAPS there) answer from the start, with what they
// use sent along. Any other tap made in between is kept and happens when all of it is here (heldTaps
// there), which is why what only a click, a change or a sent form reaches can come last. Anything
// that can happen without one (typing, a timer, the signal coming back) counts as needed early.
//
// It goes by what is written, so it errs on the early side: a name that is mentioned is used.
import { createRequire } from 'node:module';
import {
  APP_FILES,
  CORE_FILES,
  OWN_FILES,
  SCRIPT_FILES,
  TAP_FILES,
  TOWN_FILES,
} from './app-files.mjs';
import { OTHERS, OWN_DRAW, PARTS, SHARED, TAP_DRAW, TOWN_DRAW } from './code-groups.mjs';

const need = createRequire(createRequire(import.meta.url).resolve('eslint/package.json')),
  espree = need('espree'),
  { analyze } = need('eslint-scope');

// Taps that go through on your own pages before everything is here (OWN_TAP in 01-core.js).
const OWN_TAP = /data-action\^="(soc|story|acct|vw|fc|ed)-"/;

const namesIn = (p) =>
  !p
    ? []
    : p.type === 'Identifier'
      ? [p.name]
      : p.type === 'ObjectPattern'
        ? p.properties.flatMap((x) => namesIn(x.value || x.argument))
        : p.type === 'ArrayPattern'
          ? p.elements.flatMap(namesIn)
          : p.type === 'AssignmentPattern'
            ? namesIn(p.left)
            : namesIn(p.argument);

// What a listener for taps uses for the actions in `first` (FIRST_TAPS in 01-core.js), which are
// not kept waiting: everything but the branches of other actions.
function firstUses(n, first) {
  const names = new Set(),
    // The actions a test asks for: a === 'save' || a === 'city'.
    asked = (x) =>
      x?.type === 'LogicalExpression'
        ? [...asked(x.left), ...asked(x.right)]
        : x?.type === 'BinaryExpression' &&
            x.operator === '===' &&
            /^(a|action)$/.test(x.left.name || x.left.property?.name) &&
            typeof x.right.value === 'string'
          ? [x.right.value]
          : [],
    walk = (x) => {
      if (Array.isArray(x)) return x.forEach(walk);
      if (!x || typeof x.type !== 'string') return;
      if (x.type === 'Identifier') return void names.add(x.name);
      const test = x.type === 'LogicalExpression' && x.operator === '&&' ? x.left : x.test,
        actions = asked(test);
      if (actions.length && !actions.some((a) => first.includes(a))) return walk(x.alternate);
      // Not the names of properties: b.move, { move: 1 }.
      for (const k in x)
        if (!['type', 'range'].includes(k) && (!['property', 'key'].includes(k) || x.computed))
          walk(x[k]);
    };
  walk(n);
  return names;
}

// The top-level pieces of a file: what each is called, its text, and the names it uses.
function piecesOf(f, text, first = []) {
  const ast = espree.parse(text, { ecmaVersion: 2024, range: true }),
    scopes = analyze(ast, { ecmaVersion: 2024 }),
    top = scopes.globalScope,
    // A listener for any action, or for one of the first ones by name.
    hears = (code) =>
      /\[data-action\]/.test(code) || first.some((a) => code.includes(`[data-action="${a}"]`)),
    out = ast.body.map((n) => ({
      f,
      names:
        n.type === 'FunctionDeclaration'
          ? [n.id.name]
          : n.type === 'VariableDeclaration'
            ? n.declarations.flatMap((d) => namesIn(d.id))
            : [],
      declared: n.type === 'FunctionDeclaration',
      // Made of nothing as the script starts: its body runs when it is called.
      works:
        n.type === 'FunctionDeclaration' ||
        (n.type === 'VariableDeclaration' &&
          n.declarations.every((d) => !d.init || /Function/.test(d.init.type))),
      waits: waitsForAll(n, text),
      code: text.slice(...n.range),
      first: hears(text.slice(...n.range)) ? firstUses(n, first) : new Set(),
      range: n.range,
      uses: new Set(),
    }));
  let i = 0;
  const refs = scopes.scopes
    .flatMap((s) => s.references)
    .filter((r) => !r.resolved || r.resolved.scope === top)
    .map((r) => r.identifier)
    .sort((a, b) => a.range[0] - b.range[0]);
  for (const { name, range } of refs) {
    while (out[i].range[1] <= range[0]) i++;
    out[i].uses.add(name);
  }
  return out;
}

// Listening for something heldTaps keeps until all the code is here: a change, a sent form, or a
// tap on something with an action. (Other taps, on a plain link or a fold, go through at once.)
function waitsForAll(n, text) {
  const call = n.type === 'ExpressionStatement' && n.expression;
  if (
    call?.type !== 'CallExpression' ||
    !/addEventListener$/.test(text.slice(...call.callee.range))
  )
    return false;
  const type = call.arguments[0]?.value,
    code = text.slice(...n.range);
  // Only what passes by the document is kept; a media query's "change" is something else.
  if (!/^(document|window)\.addEventListener$/.test(text.slice(...call.callee.range))) return false;
  if (OWN_TAP.test(code)) return false;
  return type === 'change' || type === 'submit' || (type === 'click' && /data-action/.test(code));
}

// files: [{ f, text }] for every one of SCRIPT_FILES, in order. tables: { late: [code], town: [...] },
// made by the build and only read by these files. Gives each script's code, and the names of the
// functions another script uses, which need a stand-in until theirs is here.
export function placeCode(files, tables = {}) {
  const text = Object.fromEntries(files.map((x) => [x.f, x.text])),
    list = /const FIRST_TAPS = (\[[^\]]+\]);/.exec(text['src/app/01-core.js']);
  if (!list) throw new Error('scripts/code-place.mjs: FIRST_TAPS is not in src/app/01-core.js');
  const first = [...list[1].matchAll(/'([\w-]+)'/g)].map((m) => m[1]),
    all = [
      ...['late', 'town', 'own', 'tap'].flatMap((g) =>
        piecesOf(`(${g} tables)`, (tables[g] || []).join('\n')).map((p) => ({ ...p, group: g })),
      ),
      ...SCRIPT_FILES.filter((f) => !APP_FILES.includes(f)).flatMap((f) =>
        piecesOf(f, text[f], first),
      ),
      // The numbered parts read as one file.
      ...piecesOf('src/app', APP_FILES.map((f) => text[f]).join(''), first),
    ],
    home = new Map(all.flatMap((p) => p.names.map((n) => [n, p])));
  for (const p of all)
    p.group ??= CORE_FILES.includes(p.f)
      ? 'late'
      : TOWN_FILES.includes(p.f)
        ? 'town'
        : OWN_FILES.includes(p.f)
          ? 'own'
          : TAP_FILES.includes(p.f)
            ? 'tap'
            : 'app';
  const named = (names) =>
      names.map((n) => {
        if (!home.has(n))
          throw new Error(`scripts/code-groups.mjs: ${n} is not in the app any more`);
        return home.get(n);
      }),
    pages = named([...TOWN_DRAW, 'drawTrip', ...OWN_DRAW, ...TAP_DRAW, ...OTHERS]);
  // Everything used on the way from these pieces, stopping at the drawing of other pages.
  const reach = (from, stops = pages) => {
    const seen = new Set(from),
      todo = [...from];
    while (todo.length)
      for (const name of todo.pop().uses) {
        const p = home.get(name);
        if (!p || seen.has(p) || stops.includes(p)) continue;
        seen.add(p);
        todo.push(p);
      }
    return seen;
  };
  const drawn = (...names) => reach(named(names));
  const city = drawn('renderCity'),
    trip = drawn('renderTrip', 'drawTrip'),
    early = reach(
      [
        ...named([
          ...TOWN_DRAW.filter((x) => !['renderCity', 'renderTrip'].includes(x)),
          ...OWN_DRAW,
          ...SHARED,
          'route',
        ]),
        // What the first taps use, but for drawing the page they are on: that is here.
        ...all.flatMap((p) =>
          p.waits
            ? [...p.first].map((n) => home.get(n)).filter((x) => x && !pages.includes(x))
            : [],
        ),
        // What runs as a script starts, or listens for more than a tap.
        ...all.filter((p) => !p.names.length && !p.waits),
        // Your own pages' script and the last one start before or after these, so what their tables
        // are made of must be here already.
        ...all.filter((p) => ['own', 'tap'].includes(p.group) && p.names.length && !p.works),
      ],
      [...pages, ...named(PARTS)],
    );
  const out = { late: [], town: [], city: [], trip: [], own: [], tap: [], act: [] };
  for (const p of all) {
    if (p.group === 'app') continue;
    const stays =
      !['late', 'town'].includes(p.group) ||
      !p.names.length ||
      early.has(p) ||
      (city.has(p) && trip.has(p));
    if (!stays) p.group = city.has(p) ? 'city' : trip.has(p) ? 'trip' : 'act';
    out[p.group].push(p.code);
  }
  const shared = new Set();
  for (const p of all)
    for (const name of p.uses) {
      const x = home.get(name);
      if (x?.declared && x.group !== 'app' && x.group !== p.group) shared.add(name);
    }
  return {
    code: Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.join('\n;\n')])),
    standIns: [...shared],
  };
}
