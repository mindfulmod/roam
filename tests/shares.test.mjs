// Running the tests on several machines must never leave one out (scripts/test.mjs), and the
// photo and cover jobs start only for a branch that asked for them (scripts/own-changes.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { shares, SPLIT } from '../scripts/test.mjs';
import { ownChanges } from '../scripts/own-changes.mjs';

const here = import.meta.dirname;

test('every test file is in exactly one share, long files with all their parts', () => {
  const want = readdirSync(here)
    .filter((f) => f.endsWith('.test.mjs'))
    .flatMap((f) => Array.from({ length: SPLIT[f] || 1 }, (_, i) => `${f} ${i + 1}`))
    .sort();
  for (const n of [1, 2, 3, 4, 5, 8]) {
    const got = shares(n).flatMap((s) => s.units.map((u) => `${u.file} ${u.part}`));
    assert.deepEqual(got.sort(), want, `${n} shares`);
  }
});

test('a file run in parts takes its tests from part.mjs, and only from there', () => {
  for (const f of readdirSync(here).filter((x) => x.endsWith('.test.mjs'))) {
    const src = readFileSync(path.join(here, f), 'utf8');
    assert.equal(/^import test from '\.\/part\.mjs'/m.test(src), f in SPLIT, f);
    if (f in SPLIT)
      assert.doesNotMatch(src, /import (test|\{[^}]*\b(test|it|describe)\b).*'node:test'/, f);
  }
});

test('a data job starts for what the branch asked, not for what main brought along', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'own-changes-'));
  const git = (...a) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], {
      cwd: dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  const put = (file, text) => {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), text);
    git('add', '-A');
    git('commit', '-qm', file);
    return git('rev-parse', 'HEAD');
  };
  const none = '0'.repeat(40);
  const own = (before, paths = ['seeds/*.json']) => {
    git('update-ref', 'refs/remotes/origin/main', 'main');
    return ownChanges({ before, after: 'HEAD', paths, cwd: dir });
  };
  try {
    git('init', '-qb', 'main');
    put('seeds/one.json', '1');
    git('checkout', '-qb', 'claude/x');
    const work = put('src/a.js', 'a');
    assert.deepEqual(own(none), [], 'a new branch that asks for nothing');

    git('checkout', '-q', 'main');
    put('seeds/two.json', '2');
    git('checkout', '-q', 'claude/x');
    git('merge', '-q', '--no-edit', 'main');
    assert.deepEqual(own(work), [], 'main merged in');

    const merged = git('rev-parse', 'HEAD');
    put('seeds/three.json', '3');
    assert.deepEqual(own(merged), ['seeds/three.json'], 'asked for');
    const asked = git('rev-parse', 'HEAD');
    put('seeds/deep/four.json', '4');
    assert.deepEqual(own(asked), [], 'a folder further down is another job');
    assert.deepEqual(own(none), ['seeds/three.json'], 'first push of the branch');
    assert.deepEqual(own('1'.repeat(40)), ['seeds/three.json'], 'pushed over something gone');

    const before = git('rev-parse', 'HEAD');
    git('rm', '-q', 'seeds/three.json');
    git('commit', '-qm', 'tidy');
    assert.deepEqual(own(before), [], 'a request taken away asks for nothing');

    git('checkout', '-q', 'main');
    put('seeds/one.json', 'main');
    git('checkout', '-q', 'claude/x');
    const mine = put('seeds/one.json', 'mine');
    assert.throws(() => git('merge', '-q', '--no-edit', 'main'));
    writeFileSync(path.join(dir, 'seeds/one.json'), 'both');
    git('commit', '-qam', 'Merge main');
    assert.deepEqual(own(mine), ['seeds/one.json'], 'a request reworked while merging main');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
