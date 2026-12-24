// Which of these files did this push itself change? GitHub starts a job by path when a push brings
// the file along, also when it only merges main into the branch, and then photo, cover and weather
// jobs redo main's old requests and commit the results to a pull request that never asked.
//   node scripts/own-changes.mjs <before> <after> <path>...   prints the files, one per line
// A file counts when a commit of this push that is not on main changed it, and it still differs
// from main's. Paths are written as in the workflow's `paths:` list.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export function ownChanges({ before, after, paths, main = 'origin/main', cwd }) {
  const git = (...args) =>
    execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
      .split('\n')
      .filter(Boolean);
  const specs = paths.map((p) => `:(glob)${p}`);
  // A new branch has no "before"; after a forced push it may be gone. Then: all that main lacks.
  let known = false;
  try {
    git('cat-file', '-e', `${before}^{commit}`);
    known = true;
  } catch {
    known = false;
  }
  const commits = git('rev-list', after, `^${main}`, ...(known ? [`^${before}`] : []));
  // -c: of a merge, only what differs from both sides, so not what main brought.
  const touched = new Set(
    commits.flatMap((c) =>
      git('diff-tree', '--root', '--no-commit-id', '--name-only', '-r', '-c', c, '--', ...specs),
    ),
  );
  return git(
    'diff',
    '--name-only',
    '--no-renames',
    '--diff-filter=d',
    main,
    after,
    '--',
    ...specs,
  ).filter((f) => touched.has(f));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [before, after, ...paths] = process.argv.slice(2);
  for (const f of ownChanges({ before, after, paths })) console.log(f);
}
