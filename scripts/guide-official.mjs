// Pulls the parts of each country's Government of Canada travel advice page that the quick guide
// summarises (advisory level and emergency numbers), so data/guide.json can be checked against
// them. A changed advisory level prints a MISMATCH line: update `advisory` in data/guide.json. Runs in Actions (guide-official.yml); prints one block per country.
import { readFile } from 'node:fs/promises';

const guide = JSON.parse(await readFile(new URL('../data/guide.json', import.meta.url), 'utf8'));
const text = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&rsquo;/g, '’')
    .replace(/\s+/g, ' ');
const grab = (t, re, n = 400) => {
  const m = t.search(re);
  return m < 0 ? '' : t.slice(m, m + n);
};
for (const [name, g] of Object.entries(guide.countries)) {
  const src = (g.sources || []).find((s) => s.url.includes('travel.gc.ca'));
  if (!src) continue;
  try {
    const r = await fetch(src.url, { headers: { 'user-agent': 'Mozilla/5.0 (guide check)' } });
    const t = text(await r.text());
    const level = (t.match(
      /(Take normal security precautions|Exercise a high degree of caution|Avoid non-essential travel|Avoid all travel)/,
    ) || [''])[0];
    const emerg =
      grab(t, /Emergency services (In case|Dial|Call|For emergency)/i, 300) ||
      grab(t, /In case of emergency/i, 300);
    const LEVELS = [
      '',
      'Take normal security precautions',
      'Exercise a high degree of caution',
      'Avoid non-essential travel',
      'Avoid all travel',
    ];
    const ours = LEVELS[g.advisory?.[0] || 0];
    if (level && level !== ours) console.log(`MISMATCH ${name}: ours "${ours}", now "${level}"`);
    console.log(`### ${name}\nLEVEL: ${level}\nOURS: ${g.emergency}\nGAC: ${emerg}\n`);
  } catch (e) {
    console.log(`### ${name}\nERROR ${e.message}\n`);
  }
  await new Promise((r) => setTimeout(r, 400));
}
