// Nothing on the page wears a stock outline: every box with a border in the styles says which of
// the app's own edges it takes (scripts/edges.mjs), and the drawings are up to date.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { root } from './helpers.mjs';

const src = path.join(root, 'src');
const files = readdirSync(src).filter((f) => f.endsWith('.css') && f !== 'edges.css');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const rules = (f) =>
  [...strip(readFileSync(path.join(src, f), 'utf8')).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [
    m[1].trim(),
    m[2],
  ]);
const craft = rules('craft.css')
  .map(([s]) => s)
  .join(',');

test('a box with a plain grey outline takes one of our edges', () => {
  // Shapes with a drawing of their own: calendar leaves, tags on the map, round marks.
  const own = /leaf|cl-stack|tooltip|::|50%|\.pk-tile|\.dl-law|zoom|soc-sample|\.nav\b|\bli$/;
  const plain = [];
  for (const f of files)
    for (const [sel, body] of rules(f)) {
      if (!/border: 1(\.5)?px (solid|dashed) var\(--(line|perf)/.test(body)) continue;
      if (/border-image|border-radius: (50|100)%/.test(body) || own.test(sel)) continue;
      const last = sel.split(',')[0].trim();
      if (!craft.includes(last)) plain.push(`${f}: ${last}`);
    }
  assert.deepEqual(plain, [], 'add border-image: var(--edge-card | --edge-plate | ...) to these');
});

test('the drawn edges match their script', () => {
  const before = readFileSync(path.join(src, 'edges.css'), 'utf8');
  execFileSync(process.execPath, [path.join(root, 'scripts/edges.mjs')]);
  assert.equal(
    readFileSync(path.join(src, 'edges.css'), 'utf8'),
    before,
    'run node scripts/edges.mjs',
  );
});
