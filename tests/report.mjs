// A second reporter beside the readable one: which files took longest, and in GitHub Actions each
// failure as a note on the pull request itself, so nobody has to open the log to see what broke.
import path from 'node:path';

const esc = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');

export default async function* report(source) {
  const files = [];
  for await (const { type, data } of source) {
    if (type === 'test:fail' && process.env.GITHUB_ACTIONS && data.nesting === 0) {
      const cause = data.details?.error?.cause ?? data.details?.error;
      const text = `${data.name}\n${cause?.stack || cause?.message || cause || ''}`;
      yield `\n::error title=Test failed::${esc(text.slice(0, 1500))}\n`;
    }
    if (type === 'test:summary' && data.file)
      files.push([path.basename(data.file, '.test.mjs'), data.duration_ms / 1000]);
  }
  files.sort((a, b) => b[1] - a[1]);
  const slow = files.slice(0, 8).map(([f, s]) => `${f} ${s.toFixed(0)} s`);
  yield `\nLongest files: ${slow.join(', ')}\n`;
}
