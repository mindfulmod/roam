// Checks every source link in the traveller's quick guide (data/guide.json) and the Getting in
// cards (data/arrival.json), Getting around cards (data/around.json) and eating cards (data/food.json) answers. Runs in
// Actions (guide-links.yml), as most of these sites can't be reached from the build container.
import { readFile } from 'node:fs/promises';

const guide = JSON.parse(await readFile(new URL('../data/guide.json', import.meta.url), 'utf8'));
const arrival = JSON.parse(
  await readFile(new URL('../data/arrival.json', import.meta.url), 'utf8'),
);
const around = JSON.parse(await readFile(new URL('../data/around.json', import.meta.url), 'utf8'));
const food = JSON.parse(await readFile(new URL('../data/food.json', import.meta.url), 'utf8'));
const entry = JSON.parse(await readFile(new URL('../data/entry.json', import.meta.url), 'utf8'));
const connect = JSON.parse(
  await readFile(new URL('../data/connect.json', import.meta.url), 'utf8'),
);
// Official visa sites the US runners cannot reach at all, checked by hand on 7 Dec 2026 (each
// government names it on its own pages): Cambodia, Tanzania, Namibia.
const entryFar = new Set([
  'https://www.evisa.gov.kh/',
  'https://visa.immigration.go.tz/',
  'https://eservices.mhaiss.gov.na/',
]);
// Official visa and arrival-form sites (data/entry.json) often turn away scripts too.
const entryUrls = new Set(
  Object.values(entry.countries).flatMap((e) => [e.url, e.form?.url].filter(Boolean)),
);
// Airport and rail sites often turn away scripts (403) while the page opens fine in a browser.
const arrivalUrls = new Set([
  ...Object.values(arrival.cities).flatMap((a) => a.hubs.map((h) => h.url)),
  ...Object.values(around.cities).flatMap((a) => [a.src].filter(Boolean)),
  // Phone and power sources (data/connect.json): news and carrier pages.
  ...Object.values(connect.countries).flatMap((k) => k.src || []),
  ...connect.sources.map((s) => s.url),
]);
const urls = [
  ...new Set([
    ...[...Object.values(guide.countries), ...Object.values(guide.cities)].flatMap((g) =>
      (g.sources || []).map((s) => s.url),
    ),
    ...Object.values(arrival.cities).flatMap((a) => a.hubs.map((h) => h.url)),
    ...Object.values(around.cities).flatMap((a) => [a.url, a.src].filter(Boolean)),
    ...Object.values(food.countries).map((f) => f.url.replace(/#.*/, '')),
    ...Object.values(entry.countries).flatMap((e) => [e.url, e.form?.url, e.src].filter(Boolean)),
    ...Object.values(connect.countries).flatMap((k) => k.src || []),
    ...connect.sources.map((s) => s.url),
  ]),
];
const bad = [];
async function check(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, {
        redirect: 'follow',
        headers: { 'user-agent': 'Mozilla/5.0 (link check)' },
        signal: AbortSignal.timeout(20000),
      });
      if (r.status === 404 || r.status === 410) return bad.push(`${r.status} ${url}`);
      // The IEC site turns away scripts; the page itself is fine in a browser.
      if (r.status === 403 && url.startsWith('https://www.iec.ch/')) return;
      if (r.status === 403 && (arrivalUrls.has(url) || entryUrls.has(url))) return;
      if (r.ok) {
        // travel.gc.ca answers 200 with its search page for unknown countries.
        if (url.includes('travel.gc.ca') && !r.url.includes('/destinations/'))
          return bad.push(`moved ${url} -> ${r.url}`);
        return;
      }
      if (i === 2) bad.push(`${r.status} ${url}`);
    } catch (e) {
      if (entryFar.has(url)) return;
      if (i === 2) bad.push(`error ${url} ${e.message}`);
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
}
for (let i = 0; i < urls.length; i += 6) await Promise.all(urls.slice(i, i + 6).map(check));
console.log(`${urls.length} links, ${bad.length} failed`);
for (const b of bad) console.log(b);
process.exit(bad.length ? 1 : 0);
