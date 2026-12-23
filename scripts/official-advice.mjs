// Saves the full text of the official pages the safety facts are checked against, one file per
// country, so a person (or Claude) can read them side by side with data/*.json: the Government of
// Canada and UK travel advice pages and the CDC traveller page. Runs in Actions
// (official-advice.yml, by hand), which keeps the files as an artifact for a week.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const guide = JSON.parse(await readFile(new URL('../data/guide.json', import.meta.url), 'utf8'));
const out = process.argv[2] || 'advice';
const only = process.argv.slice(3);
// gov.uk page names that are not just the country name in lower case with dashes.
const UK = {
  Bahamas: 'bahamas',
  Czechia: 'czech-republic',
  'Hong Kong SAR': 'hong-kong',
  'Israel and Palestine': 'israel',
  'Macau (China)': 'macao',
  'Faroe Islands': 'denmark',
  'Puerto Rico': 'usa',
  'United States': 'usa',
  Türkiye: 'turkey',
  'United Kingdom': '',
};
const slug = (n) =>
  n
    .toLowerCase()
    .replace(/[^a-z]+/g, '-')
    .replace(/^-|-$/g, '');
const text = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<nav[\s\S]*?<\/nav>/g, ' ')
    .replace(/<h[1-6][^>]*>/g, '\n\n## ')
    .replace(/<li[^>]*>/g, '\n- ')
    .replace(/<\/(p|div|h[1-6]|tr|dt|dd|ul)>|<br[^>]*>/g, '\n')
    .replace(/<a [^>]*href="(https?:[^"]+)"[^>]*>([\s\S]*?)<\/a>/g, '$2 <$1>')
    .replace(/<(?!https?:)[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&rsquo;|&#8217;/g, '’')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
const get = async (url, kind = 'text') => {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, {
        headers: { 'user-agent': 'Mozilla/5.0 (guide check)' },
        signal: AbortSignal.timeout(30000),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r[kind]();
    } catch (e) {
      if (i > 1) throw e;
      await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
    }
  }
};
const page = async (url) => {
  const html = await get(url);
  const main = html.search(/<main[\s>]/);
  return text(main < 0 ? html : html.slice(main, html.indexOf('</main>', main)));
};
const govuk = async (name) => {
  const s = UK[name] ?? slug(name);
  if (!s) return '(no page: this is the UK)';
  const j = await get(`https://www.gov.uk/api/content/foreign-travel-advice/${s}`, 'json');
  return (
    `Updated ${j.public_updated_at}: ${j.details.change_description || ''}\n` +
    j.details.parts.map((p) => `\n# ${p.title}\n${text(p.body)}`).join('\n')
  );
};

await mkdir(out, { recursive: true });
let bad = 0;
for (const [name, g] of Object.entries(guide.countries)) {
  if (only.length && !only.includes(name)) continue;
  const src = (host) => (g.sources || []).find((s) => s.url.includes(host))?.url;
  const failed = (k) => (e) => {
    bad++;
    console.log(`${name} ${k}: ERROR ${e.message}`);
    return `ERROR ${e.message}`;
  };
  const jobs = { uk: govuk(name).catch(failed('uk')) };
  if (src('travel.gc.ca')) jobs.ca = page(src('travel.gc.ca')).catch(failed('ca'));
  if (src('cdc.gov')) jobs.cdc = page(src('cdc.gov')).catch(failed('cdc'));
  for (const [k, job] of Object.entries(jobs)) {
    const t = await job;
    await writeFile(`${out}/${slug(name)}.${k}.txt`, t + '\n');
  }
  await new Promise((r) => setTimeout(r, 300));
}
console.log(`Done, ${bad} pages failed`);
