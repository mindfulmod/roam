// Checks every source link in the app's data files (data/*.json): the quick guide, Getting in,
// Getting around, eating, border, phone, where to stay, money, weather and the rest. Photo files
// (photos.json, gallery.json) are left out: their links are checked by the photo sweeps.
// Runs in Actions (guide-links.yml), as most of these sites can't be reached from the build
// container.
//
// Only a link that is really gone fails the check: 404/410 on every try, a site name that no
// longer exists, or a travel.gc.ca page that now lands on its search page. Many airport, rail and
// government sites turn away scripts (401/403/429) or are slow from US runners; those are listed
// as warnings, because the page opens fine in a browser. Every failure is tried again a few times,
// then once more after a pause, so one slow answer doesn't fail a pull request.
import { readFile, readdir } from 'node:fs/promises';

const dataDir = new URL('../data/', import.meta.url);
const SKIP_FILES = new Set(['photos.json', 'gallery.json']);
// Official visa sites the US runners cannot reach at all, checked by hand on 7 Dec 2026 (each
// government names it on its own pages): Cambodia, Tanzania, Namibia, Uganda.
const FAR = new Set([
  'https://www.evisa.gov.kh/',
  'https://visa.immigration.go.tz/',
  'https://eservices.mhaiss.gov.na/',
  'https://visas.immigration.go.ug/',
]);
// Not pages: API bases and search links that need a query.
const NOT_PAGES = [/[{}]/, /^https:\/\/power\.larc\.nasa\.gov\/api\//];

const urls = new Map(); // url -> first file it appears in
for (const name of (await readdir(dataDir)).sort()) {
  if (!name.endsWith('.json') || SKIP_FILES.has(name)) continue;
  const text = await readFile(new URL(name, dataDir), 'utf8');
  for (const m of text.matchAll(/"(https?:\/\/[^"\s]+)"/g)) {
    const url = m[1].replace(/#.*/, '');
    if (NOT_PAGES.some((re) => re.test(url))) continue;
    if (!urls.has(url)) urls.set(url, name);
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const BLOCKED = new Set([401, 403, 405, 406, 429, 451, 999]);

// One look at a link: 'ok', 'dead <why>', 'blocked <status>' or 'flaky <why>'.
async function look(url) {
  try {
    const r = await fetch(url, {
      redirect: 'follow',
      headers: {
        'user-agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36 TandemRoadsLinkCheck',
        accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
        'accept-language': 'en',
      },
      signal: AbortSignal.timeout(25000),
    });
    r.body?.cancel().catch(() => {});
    if (r.status === 404 || r.status === 410) return `dead ${r.status}`;
    if (BLOCKED.has(r.status)) return `blocked ${r.status}`;
    if (r.ok) {
      // travel.gc.ca answers 200 with its search page for unknown countries.
      if (url.includes('travel.gc.ca/destinations/') && !r.url.includes('/destinations/'))
        return `dead moved -> ${r.url}`;
      return 'ok';
    }
    return `flaky ${r.status}`;
  } catch (e) {
    const code = e.cause?.code || '';
    if (code === 'ENOTFOUND') return `dead no such site (${code})`;
    return `flaky ${code || e.name || e.message}`;
  }
}

async function check(url) {
  let last = '';
  for (let i = 0; i < 4; i++) {
    last = await look(url);
    if (last === 'ok' || last.startsWith('blocked')) return last;
    await wait([2000, 5000, 10000, 0][i]);
  }
  return last;
}

// Same site one link at a time (kind to small servers and Wikivoyage), up to 8 sites at once.
async function run(list) {
  const byHost = new Map();
  for (const u of list) {
    const h = new URL(u).host;
    byHost.set(h, [...(byHost.get(h) || []), u]);
  }
  const hosts = [...byHost.keys()];
  const out = new Map();
  async function worker() {
    while (hosts.length) {
      for (const u of byHost.get(hosts.shift())) {
        out.set(u, await check(u));
        await wait(300);
      }
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker));
  return out;
}

// Wikivoyage turns away quick page loads (429), so its pages are checked through its API, 50 at
// a time: a page that no longer exists comes back as missing.
async function wikivoyage(list) {
  const out = new Map();
  const byHost = new Map();
  for (const u of list) {
    const { host, pathname } = new URL(u);
    const title = decodeURIComponent(pathname.replace(/^\/wiki\//, '')).replace(/_/g, ' ');
    byHost.set(host, [...(byHost.get(host) || []), [u, title]]);
  }
  for (const [host, pairs] of byHost) {
    for (let i = 0; i < pairs.length; i += 50) {
      const part = pairs.slice(i, i + 50);
      const api = `https://${host}/w/api.php?action=query&format=json&formatversion=2&redirects=1&titles=${encodeURIComponent(part.map((p) => p[1]).join('|'))}`;
      let j = null;
      for (let t = 0; t < 4 && !j; t++) {
        try {
          const r = await fetch(api, {
            headers: { 'user-agent': 'TandemRoadsLinkCheck/1.0 (github.com/mindfulmod/roam)' },
            signal: AbortSignal.timeout(25000),
          });
          if (r.ok) j = await r.json();
        } catch {
          /* tried again below */
        }
        if (!j) await wait(5000 * (t + 1));
      }
      const norm = new Map((j?.query?.normalized || []).map((n) => [n.from, n.to]));
      const missing = new Set(
        (j?.query?.pages || []).filter((p) => p.missing || p.invalid).map((p) => p.title),
      );
      for (const [u, title] of part) {
        if (!j) out.set(u, 'flaky wikivoyage api');
        else out.set(u, missing.has(norm.get(title) || title) ? 'dead 404 (no such page)' : 'ok');
      }
    }
  }
  return out;
}

const isWv = (u) => /^https:\/\/[a-z]+\.wikivoyage\.org\/wiki\//.test(u);
let results = new Map([
  ...(await wikivoyage([...urls.keys()].filter(isWv))),
  ...(await run([...urls.keys()].filter((u) => !isWv(u)))),
]);
const again = [...results]
  .filter(([, r]) => r !== 'ok' && !r.startsWith('blocked'))
  .map(([u]) => u);
if (again.length) {
  console.log(`${again.length} links failed; trying them once more in 30 s`);
  await wait(30000);
  for (const [u, r] of await run(again)) results.set(u, r);
}

const bad = [];
const warn = [];
for (const [u, r] of results) {
  if (r === 'ok') continue;
  const line = `${r}  ${u}  (${urls.get(u)})`;
  if (r.startsWith('dead') && !FAR.has(u)) bad.push(line);
  else warn.push(line);
}
console.log(`${results.size} links, ${bad.length} gone, ${warn.length} could not be checked`);
if (warn.length)
  console.log('\nCould not check (site turns away scripts, or slow):\n' + warn.join('\n'));
if (bad.length) console.log('\nGone (fix these):\n' + bad.join('\n'));
process.exit(bad.length ? 1 : 0);
