// Refreshes the popularity signals stored under place.signals in data/cities/*.json.
//
//   node scripts/refresh-signals.mjs                 # Wikipedia readership (no key needed)
//   node scripts/refresh-signals.mjs --city tokyo    # one city only
//
// Wikipedia: total page views over the last 12 complete months, for sights only
// (a restaurant's "wiki" title is often a dish, not the venue). The title is
// resolved through redirects and must have coordinates within MAX_KM of the
// place, so a page about something else never counts.
//
// Months when a place was in the news count as ordinary busy months (see calmMonths), so an
// accident or a robbery never lifts a sight above the ones people travel for.
//
// Wikidata (public domain): in how many languages Wikipedia has an article on the place, whether
// it is on the UNESCO World Heritage list, and its latest yearly visitor count with its source.
//
// No Google Places data: its terms allow storing only the place ID, bar derived
// content, and bar showing it beside a non-Google map. Plain Google Maps links are fine.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const citiesDir = path.join(root, 'data/cities');
const UA = 'TandemRoads/2.0 (https://github.com/mindfulmod/roam)';
const MAX_KM = 3;
const onlyCity = process.argv.includes('--city')
  ? process.argv[process.argv.indexOf('--city') + 1]
  : null;
const today = new Date().toISOString().slice(0, 10);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function km(a, b) {
  const R = 6371,
    rad = Math.PI / 180,
    dLat = (b.lat - a.lat) * rad,
    dLon = (b.lon - a.lon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
// Wikimedia rate-limits bursts, so space out calls and back off on 429,
// honouring Retry-After when it is sent.
const GAP_MS = 250;
let lastCall = 0;
async function getJson(url, init = {}, tries = 6) {
  for (let i = 1; ; i++) {
    const wait = lastCall + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    const res = await fetch(url, {
      ...init,
      headers: { 'User-Agent': UA, ...(init.headers || {}) },
    });
    if (res.ok) return res.json();
    if (res.status === 404) return null;
    if (i >= tries || (res.status < 500 && res.status !== 429))
      throw new Error(`${res.status} ${url}`);
    const retryAfter = Number(res.headers.get('retry-after'));
    await sleep(retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** i);
  }
}

// Last 12 complete months, as YYYYMMDD bounds for the pageviews API.
function lastYear() {
  const now = new Date();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 11, 1));
  const f = (d) => d.toISOString().slice(0, 10).replaceAll('-', '');
  return [f(start), f(end)];
}
const [START, END] = lastYear();

// Resolve titles in batches of 50: follow redirects, drop missing pages and
// disambiguation pages, and keep coordinates for the distance check.
async function resolveTitles(titles) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const q = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      redirects: '1',
      prop: 'coordinates|pageprops',
      ppprop: 'disambiguation',
      titles: batch.join('|'),
    });
    const j = await getJson('https://en.wikipedia.org/w/api.php?' + q);
    const norm = new Map();
    for (const n of j.query.normalized || []) norm.set(n.from, n.to);
    const redir = new Map();
    for (const r of j.query.redirects || []) redir.set(r.from, r.to);
    const pages = new Map((j.query.pages || []).map((p) => [p.title, p]));
    for (const t of batch) {
      const n = norm.get(t) || t;
      const page = pages.get(redir.get(n) || n);
      if (!page || page.missing || page.pageprops?.disambiguation !== undefined) continue;
      const c = page.coordinates?.[0];
      out.set(t, { title: page.title, coords: c ? { lat: c.lat, lon: c.lon } : null });
    }
  }
  return out;
}

// A news story can bring a year's readers in a week. A month counts for at most twice the usual one.
function calmMonths(months) {
  const usual = [...months].sort((a, b) => a - b)[Math.floor(months.length / 2)];
  return months.map((v) => Math.min(v, usual * 2));
}

// What Wikidata says about each article, by its English Wikipedia title.
const NOT_A_LANGUAGE = new Set([
  'commonswiki',
  'specieswiki',
  'metawiki',
  'simplewiki',
  'wikidatawiki',
]);
const HERITAGE = new Set(['Q9259', 'Q43113623']); // World Heritage Site, part of one
async function worldFacts(titles) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const q = new URLSearchParams({
      action: 'wbgetentities',
      format: 'json',
      sites: 'enwiki',
      props: 'sitelinks|claims',
      titles: titles.slice(i, i + 50).join('|'),
    });
    const j = await getJson('https://www.wikidata.org/w/api.php?' + q);
    for (const e of Object.values(j.entities || {})) {
      const title = e.sitelinks?.enwiki?.title;
      if (!title) continue;
      const claims = (id) => (e.claims?.[id] || []).filter((x) => x.rank !== 'deprecated'),
        value = (x) => x.mainsnak?.datavalue?.value,
        whs = claims('P757').map(value).find(Boolean),
        listed = claims('P1435').some((x) => HERITAGE.has(value(x)?.id) && !x.qualifiers?.P582),
        // Yearly visitors that name their year and where the number comes from.
        visits = claims('P1174')
          .map((x) => ({
            count: Number(value(x)?.amount),
            year: Number(x.qualifiers?.P585?.[0]?.datavalue?.value?.time?.slice(1, 5)),
            url: (x.references || [])
              .map((r) => r.snaks?.P854?.[0]?.datavalue?.value)
              .find((u) => /^https?:/.test(u || '')),
          }))
          .filter((x) => x.count > 0 && x.year >= 2022 && x.url)
          .sort((a, b) => b.year - a.year)[0];
      out.set(title, {
        languages: Object.keys(e.sitelinks).filter(
          (k) => k.endsWith('wiki') && !NOT_A_LANGUAGE.has(k),
        ).length,
        heritage:
          whs || listed
            ? {
                url: whs
                  ? `https://whc.unesco.org/en/list/${parseInt(whs, 10)}`
                  : `https://www.wikidata.org/wiki/${e.id}`,
              }
            : null,
        visits,
        id: e.id,
      });
    }
  }
  return out;
}

async function wikipediaViews(title) {
  const t = encodeURIComponent(title.replaceAll(' ', '_'));
  const j = await getJson(
    `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${t}/monthly/${START}/${END}`,
  );
  if (!j) return null;
  // An article renamed (or created) during the year only has views under this title from
  // then on, so "Casa Milà" moved to "La Pedrera, Barcelona" showed a few thousand readers.
  // Count from the first month with at least a tenth of the peak month and scale that to 12 months.
  // The API leaves out months with no views, which for a renamed article are the first ones.
  const got = j.items.map((x) => x.views),
    months = [...Array(Math.max(0, 12 - got.length)).fill(0), ...got],
    peak = Math.max(0, ...months),
    from = months.findIndex((v) => v >= peak * 0.1);
  if (!peak) return 0;
  const counted = calmMonths(months.slice(from));
  return Math.round((counted.reduce((s, v) => s + v, 0) * 12) / counted.length);
}

const files = (await readdir(citiesDir)).filter(
  (f) => f.endsWith('.json') && (!onlyCity || f === onlyCity + '.json'),
);
const tally = { wikipedia: 0, skipped: 0 };
for (const file of files) {
  const fp = path.join(citiesDir, file);
  const city = JSON.parse(await readFile(fp, 'utf8'));
  // A place never borrows readers from the city's own article (unless it is the place the
  // city is named after: ownsCityArticle) or from a broader topic ("Scuba diving",
  // "Aurora"): those are marked noReadership and stay unranked.
  const sights = city.items.filter((p) => p.kind === 'see' && p.wiki);
  const resolved = await resolveTitles([
    ...new Set([city.wiki, ...sights.map((p) => p.wiki)]),
  ]).catch((e) => {
    console.warn(
      `${city.name}: title lookup failed, keeping previous Wikipedia data (${e.message})`,
    );
    return null;
  });
  const facts = resolved
    ? await worldFacts([...new Set([...resolved.values()].map((r) => r.title))]).catch((e) => {
        console.warn(`${city.name}: Wikidata failed, keeping previous facts (${e.message})`);
        return null;
      })
    : null;
  for (const p of city.items) {
    p.signals ||= {};
    if (p.kind === 'see' && p.wiki && resolved) {
      const r = resolved.get(p.wiki);
      const borrowed =
        p.noReadership || (!p.ownsCityArticle && r && r.title === resolved.get(city.wiki)?.title);
      if (r && !borrowed && (!r.coords || km(p, r.coords) <= MAX_KM || p.pinApproximate)) {
        // One failed lookup keeps the previous value instead of aborting the run.
        const views = await wikipediaViews(r.title).catch((e) => {
          console.warn(`wikipedia ${p.id}: ${e.message}`);
          return undefined;
        });
        if (views) {
          p.signals.wikipedia = {
            views,
            period: `${START.slice(0, 6)}-${END.slice(0, 6)}`,
            title: r.title,
            url:
              'https://en.wikipedia.org/wiki/' + encodeURIComponent(r.title.replaceAll(' ', '_')),
            checked: today,
          };
          tally.wikipedia++;
        }
        const f = facts?.get(r.title);
        if (f) {
          const wikidata = 'https://www.wikidata.org/wiki/' + f.id;
          p.signals.languages = { count: f.languages, url: wikidata, checked: today };
          if (f.heritage) p.signals.heritage = { ...f.heritage, checked: today };
          else delete p.signals.heritage;
          if (f.visits) p.signals.visits = { ...f.visits, checked: today };
          else delete p.signals.visits;
        }
      } else {
        for (const k of ['wikipedia', 'languages', 'heritage', 'visits']) delete p.signals[k];
        tally.skipped++;
      }
    }
    delete p.signals.google;
    if (!Object.keys(p.signals).length) delete p.signals;
  }
  await writeFile(fp, JSON.stringify(city, null, 2) + '\n');
  console.log(`${city.name}: done`);
}
console.log(
  `Wikipedia: ${tally.wikipedia} places, skipped ${tally.skipped} (no matching article).`,
);
