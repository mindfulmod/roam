// Prints the full text of the official pages the safety facts are checked against, so a person (or
// Claude) can read them side by side with data/*.json: the Government of Canada and UK travel
// advice pages and the CDC traveller page. Runs in Actions (official-advice.yml, by hand); each
// page starts with a "@@@ <country> <ca|uk|cdc>" line in the log. Name countries to print only those.
import { readFile } from 'node:fs/promises';

const guide = JSON.parse(await readFile(new URL('../data/guide.json', import.meta.url), 'utf8'));
const only = process.argv.slice(2);
// gov.uk page names that are not just the country name in lower case with dashes.
const UK = {
  Bahamas: 'the-bahamas',
  Czechia: 'czechia',
  'Cook Islands': '',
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
  if (!s) return '(the UK has no page for it)';
  const j = await get(`https://www.gov.uk/api/content/foreign-travel-advice/${s}`, 'json');
  return (
    `Updated ${j.public_updated_at}: ${j.details.change_description || ''}\n` +
    j.details.parts.map((p) => `\n# ${p.title}\n${text(p.body)}`).join('\n')
  );
};

const failed = [];
const queue = Object.entries(guide.countries).filter(([n]) => !only.length || only.includes(n));
const worker = async () => {
  while (queue.length) {
    const [name, g] = queue.shift();
    const src = (host) => (g.sources || []).find((s) => s.url.includes(host))?.url;
    const jobs = { ca: src('travel.gc.ca'), uk: 'govuk', cdc: src('cdc.gov') };
    for (const [k, url] of Object.entries(jobs)) {
      if (!url) continue;
      try {
        const t = await (k === 'uk' ? govuk(name) : page(url));
        console.log(`@@@ ${name} ${k}\n${t}`);
      } catch (e) {
        failed.push(`${name} ${k}: ${e.message}`);
      }
    }
  }
};
await Promise.all(Array.from({ length: 6 }, worker));
console.log(`@@@ DONE, ${failed.length} pages failed\n${failed.join('\n')}`);
