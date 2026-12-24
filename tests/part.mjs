// A long test file can be run in parts, side by side: scripts/test.mjs sets TEST_PART=2/4 and every
// fourth test of the file runs, starting at the second. Without TEST_PART all of them run, so a
// file still works on its own with `node --test`. Import `test` from here instead of 'node:test',
// and list the file in SPLIT in scripts/test.mjs.
import nodeTest from 'node:test';

const [part, parts] = (process.env.TEST_PART || '1/1').split('/').map(Number);
let seen = 0;

export default function test(...args) {
  if (seen++ % parts === part - 1) return nodeTest(...args);
}
