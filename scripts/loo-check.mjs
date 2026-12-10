// Prints the toilet and drinking-water lines of each country's Wikivoyage article and Government of
// Canada travel advice page, to compare with data/loo.json and the quick guide's tap water level.
// Runs in Actions by hand (loo-check.yml): the cloud container can't reach either site.
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const loo = JSON.parse(await readFile(new URL('data/loo.json', root), 'utf8'));
const guide = JSON.parse(await readFile(new URL('data/guide.json', root), 'utf8'));
const only = process.argv.slice(2);
const WV = {
  'Hong Kong SAR': 'Hong Kong',
  'Macau (China)': 'Macau',
  'Israel and Palestine': 'Israel',
  Türkiye: 'Turkey',
  'Bosnia and Herzegovina': 'Bosnia and Herzegovina',
  'Faroe Islands': 'Faroe Islands',
};
const LOO =
  /\b(toilets?|restrooms?|WCs?|loos?|lavator\w*|bathrooms?|squat\w*|bidets?|washlets?|toilet paper|tissues?|bum gun|hose)\b/i;
const WATER =
  /\b(tap water|drinking water|drink the water|water is (safe|potable|drinkable|fine)|bottled water|potable|refill|water fountains?|drinking fountains?)\b/i;
const strip = (s) =>
  s
    .replace(/\{\{[^{}]*\}\}/g, ' ')
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/\[https?:\S+ ([^\]]*)\]/g, '$1')
    .replace(/'''?|<[^>]+>/g, '')
    .replace(/\s+/g, ' ');
const html = (h) =>
  h
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<\/(p|li|h\d|dt|dd)>/g, '. ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&rsquo;/g, '’')
    .replace(/\s+/g, ' ');
const pick = (t, re, n) =>
  [
    ...new Set(
      t
        .split(/(?<=[.!?])\s+|\n+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 20 && s.length < 400 && re.test(s)),
    ),
  ].slice(0, n);
const get = async (url) => {
  const r = await fetch(url, {
    headers: { 'user-agent': 'TandemRoadsDataCheck/1.0 (github actions)' },
  });
  return r.ok ? r.text() : '';
};
for (const name of Object.keys(loo.countries)) {
  if (only.length && !only.includes(name)) continue;
  const o = loo.countries[name];
  const w = guide.countries[name]?.water;
  console.log(
    `### ${name}  [ours: pay ${o.pay} ${o.coin || ''} | seat ${o.seat} | bin ${!!o.bin} | wash ${o.wash || '-'} | water ${w?.[0]}]`,
  );
  try {
    const raw = strip(
      await get(
        `https://en.wikivoyage.org/w/index.php?title=${encodeURIComponent((WV[name] || name).replace(/ /g, '_'))}&action=raw&redirect=yes`,
      ),
    );
    let t = raw;
    const red = raw.match(/^#REDIRECT\s*(.+)/i);
    if (red)
      t = strip(
        await get(
          `https://en.wikivoyage.org/w/index.php?title=${encodeURIComponent(red[1].trim().replace(/ /g, '_'))}&action=raw`,
        ),
      );
    for (const l of pick(t, LOO, 10)) console.log('- WV loo: ' + l);
    for (const l of pick(t, WATER, 6)) console.log('- WV water: ' + l);
  } catch (e) {
    console.log('- WV ERROR ' + e.message);
  }
  const src = (guide.countries[name]?.sources || []).find((s) => s.url.includes('travel.gc.ca'));
  if (src)
    try {
      for (const l of pick(
        html(await get(src.url)),
        /\b(tap water|drinking water|boiled|bottled water|water supply|water quality)\b/i,
        4,
      ))
        console.log('- GC water: ' + l);
    } catch (e) {
      console.log('- GC ERROR ' + e.message);
    }
  console.log('');
  await new Promise((r) => setTimeout(r, 500));
}
// Wikivoyage's Toilets travel topic has a line or two for many countries.
try {
  const t = strip(await get('https://en.wikivoyage.org/w/index.php?title=Toilets&action=raw'));
  console.log('### Wikivoyage Toilets topic\n' + t.slice(0, 60000));
} catch (e) {
  console.log('Toilets topic ERROR ' + e.message);
}
