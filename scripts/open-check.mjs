// Which places may have closed, moved or shut for works? A list to check by hand, never a verdict.
// Reads every place in data/cities and asks four public sources:
//   wikidata   an end date on the place (P576 dissolved, P3999 date of official closure) or a
//              state of use (P5817) that says closed
//   wikipedia  sentences in its own article that speak of closing, works or reopening in the last
//              year or later
//   osm        restaurants, cafes, shops: the venue is on the map as disused/was, or is gone from it
//   site       the place's own source links: a dead address or a page that says it closed for good
// Run by .github/workflows/open-check.yml (push seeds/open/request.json {"cities": []}, empty =
// all cities; the cloud sandbox can't reach these hosts). Writes seeds/open/report.json.
// Then confirm each lead with an official page or two recent sources before touching a place:
// a closed place is replaced, a long closure goes in data/works.json.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'place-open-check/1.0';
const YEAR = new Date().getUTCFullYear();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const request = JSON.parse(
  await readFile(path.join(root, 'seeds/open/request.json'), 'utf8').catch(() => '{}'),
);
const only = process.argv.slice(2).length ? process.argv.slice(2) : request.cities || [];

const cities = [];
for (const f of (await readdir(path.join(root, 'data/cities'))).sort()) {
  const c = JSON.parse(await readFile(path.join(root, 'data/cities', f), 'utf8'));
  if (!only.length || only.includes(c.id)) cities.push(c);
}
const places = cities.flatMap((c) => c.items.map((p) => ({ ...p, city: c })));
const report = {};
const add = (p, source, what) => {
  const r = (report[p.id] ||= { name: p.name, city: p.city.id, kind: p.kind, leads: [] });
  r.leads.push([source, what]);
};
const save = () =>
  writeFile(
    path.join(root, 'seeds/open/report.json'),
    JSON.stringify(
      { checked: new Date().toISOString().slice(0, 10), cities: only, places: report },
      null,
      1,
    ) + '\n',
  );

async function get(url, opt = {}, tries = 4) {
  for (let i = 1; ; i++) {
    let why;
    try {
      const r = await fetch(url, {
        ...opt,
        headers: { 'User-Agent': UA, ...opt.headers },
        signal: AbortSignal.timeout(opt.ms || 60000),
      });
      const t = await r.text();
      if (r.ok && t.startsWith('{')) {
        const j = JSON.parse(t);
        if (!j.error) return j;
      }
      why = `${r.status} ${t.slice(0, 80)}`;
    } catch (e) {
      why = e.message;
    }
    if (i >= tries) throw new Error(`${why} ${url.slice(0, 120)}`);
    await sleep(8000 * i);
  }
}
// A few at a time, in order of arrival.
async function pool(list, n, fn) {
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < list.length) {
        const x = list[i++];
        try {
          await fn(x);
        } catch (e) {
          console.log('  skipped:', e.message);
        }
      }
    }),
  );
}

// 1. Wikidata: end dates and "closed" states.
{
  const byQ = Map.groupBy(
    places.filter((p) => p.wikidata),
    (p) => p.wikidata,
  );
  const ids = [...byQ.keys()],
    states = new Map();
  for (let i = 0; i < ids.length; i += 50) {
    const j = await get(
      'https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=claims&ids=' +
        ids.slice(i, i + 50).join('|'),
    );
    for (const [q, e] of Object.entries(j.entities || {})) {
      const val = (k) =>
        (e.claims?.[k] || [])
          .filter((c) => c.rank !== 'deprecated')
          .map((c) => c.mainsnak?.datavalue?.value);
      for (const k of ['P576', 'P3999'])
        for (const v of val(k))
          if (v?.time)
            for (const p of byQ.get(q) || []) add(p, 'wikidata', `${k} ${v.time.slice(1, 11)}`);
      for (const v of val('P5817')) if (v?.id) states.set(q, v.id);
    }
    await sleep(200);
  }
  const vals = [...new Set(states.values())];
  for (let i = 0; i < vals.length; i += 50) {
    const j = await get(
      'https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=labels&languages=en&ids=' +
        vals.slice(i, i + 50).join('|'),
    );
    for (const [v, e] of Object.entries(j.entities || {})) {
      const label = e.labels?.en?.value || v;
      if (!/clos|abandon|disus|demol|construct|decommission|ruin/i.test(label)) continue;
      for (const [q, s] of states)
        if (s === v) for (const p of byQ.get(q)) add(p, 'wikidata', label);
    }
  }
  console.log('wikidata done', ids.length);
  await save();
}

// 2. Wikipedia: what the article itself says about closing or works, last year onward.
{
  const own = places.filter((p) => p.wiki && p.wiki !== p.city.wiki);
  const byTitle = Map.groupBy(own, (p) => p.wiki);
  const SHUT =
    /\b(clos(?:e|ed|es|ing|ure)|shut(?:s|ting)?|renovat\w+|refurbish\w+|restoration|reopen\w*|re-open\w*|demolish\w*|relocat\w+|renamed|ceased)\b/i;
  const years = new RegExp(`\\b(${[-1, 0, 1, 2, 3, 4].map((d) => YEAR + d).join('|')})\\b`);
  await pool([...byTitle], 4, async ([title, ps]) => {
    const j = await get(
      'https://en.wikipedia.org/w/api.php?action=query&format=json&prop=extracts&explaintext=1&redirects=1&titles=' +
        encodeURIComponent(title),
    );
    const text = Object.values(j.query?.pages || {})[0]?.extract || '';
    const hits = text
      .split(/(?<=[.!?])\s+|\n+/)
      .filter((s) => SHUT.test(s) && years.test(s))
      .slice(0, 5)
      .map((s) => s.slice(0, 320));
    const first = text.slice(0, 500);
    if (
      /\b(was|were) an? [^.]{0,80}\b(restaurant|museum|market|shop|store|caf[eé]|bar|hotel|park|attraction|theatre|theater)\b/i.test(
        first,
      )
    )
      hits.unshift('LEAD: ' + first.slice(0, 260));
    for (const p of ps) for (const h of hits) add(p, 'wikipedia', h);
    await sleep(100);
  });
  console.log('wikipedia done', byTitle.size);
  await save();
}

// 3. OpenStreetMap: is the venue still there under its name?
{
  const HOSTS = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ];
  const fold = (s) =>
    String(s || '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\u3040-\u9fff\uac00-\ud7af\u0e00-\u0e7f\u0600-\u06ff]+/g, ' ')
      .trim();
  const WEAK = new Set(
    'the of and a la le el il de du des da restaurant restaurante ristorante trattoria osteria cafe bar market food house shop store street'.split(
      ' ',
    ),
  );
  const words = (s) =>
    fold(s)
      .split(' ')
      .filter((w) => w.length > 2 && !WEAK.has(w));
  const GONE = /^(disused|was|abandoned|demolished|removed|closed)(:|$)/;
  for (const c of cities) {
    const eat = c.items.filter((p) => p.kind === 'eat' || p.kind === 'shop');
    if (!eat.length) continue;
    const q = `[out:json][timeout:120];(${eat
      .map((p) => {
        const at = `(around:250,${p.lat},${p.lon})`;
        return `nwr${at}[name][~"^(amenity|shop|tourism)$"~"."];nwr${at}[~"^(disused|was|abandoned|demolished|removed|closed)"~"."];nwr${at}[old_name];`;
      })
      .join('')});out tags center;`;
    let j;
    for (let i = 0; i < 4 && !j; i++)
      j = await get(
        HOSTS[i % 2],
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: 'data=' + encodeURIComponent(q),
          ms: 150000,
        },
        1,
      ).catch(() => sleep(15000 * (i + 1)));
    if (!j) {
      console.log('  osm skipped', c.id);
      continue;
    }
    for (const p of eat) {
      const want = words(p.name).filter((w) => !words(c.name).includes(w)),
        local = fold(p.local?.name);
      if (!want.length && !local) continue;
      let live = null,
        gone = null;
      for (const e of j.elements) {
        const t = e.tags || {},
          names = Object.entries(t).filter(([k]) => /name/.test(k)),
          hit = names.find(([, v]) => {
            const f = ' ' + fold(v) + ' ';
            return (
              (want.length &&
                want.filter((w) => f.includes(' ' + w)).length >= Math.min(2, want.length)) ||
              (local && f.includes(local))
            );
          });
        if (!hit) continue;
        if (Object.keys(t).some((k) => GONE.test(k)) && !t.amenity && !t.shop) gone = t;
        else if (hit[0].startsWith('old_name') || hit[0].startsWith('was:')) gone ||= t;
        else live = t;
      }
      if (live) continue;
      if (gone) add(p, 'osm', 'gone: ' + JSON.stringify(gone).slice(0, 260));
      else add(p, 'osm', 'not on the map by this name');
    }
    await sleep(1500);
  }
  console.log('osm done');
  await save();
}

// 4. The place's own links.
{
  const SAID =
    /permanently closed|closed (?:its|our) doors|closed for good|we have closed|now closed|has closed|closed until|closed for (?:renovation|refurbishment|restoration)|閉店いたしました|閉店しました|閉店のお知らせ|長期休館|definitivamente cerrado|cerrado permanentemente|chiuso definitivamente|définitivement fermé|dauerhaft geschlossen/i;
  const byUrl = Map.groupBy(
    places.flatMap((p) => (p.sourceUrls || []).map((u) => ({ p, u }))),
    (x) => x.u,
  );
  const skip = /wikipedia|wikimedia|tripadvisor|google\.|michelin/;
  await pool(
    [...byUrl].filter(([u]) => !skip.test(u)),
    12,
    async ([u, xs]) => {
      let what = '';
      try {
        const r = await fetch(u, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; place-open-check/1.0)' },
          signal: AbortSignal.timeout(25000),
        });
        if (r.status === 404 || r.status === 410) what = `${r.status} ${u}`;
        else if (r.ok) {
          const t = (await r.text())
            .slice(0, 600000)
            .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ');
          const m = t.match(SAID);
          if (m) what = `says “${t.slice(Math.max(0, m.index - 120), m.index + 160)}” ${u}`;
        }
      } catch (e) {
        if (/ENOTFOUND/.test(e.cause?.code || e.message)) what = `no such address ${u}`;
      }
      if (what) for (const { p } of xs) add(p, 'site', what);
    },
  );
  console.log('sites done', byUrl.size);
  await save();
}
const n = Object.values(report);
console.log(`${n.length} of ${places.length} places have a lead`);
