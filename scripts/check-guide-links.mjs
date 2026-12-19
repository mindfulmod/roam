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
//
// Two ways to run it (the full list is ~1,700 links and takes over 20 minutes in one go):
//   node scripts/check-guide-links.mjs --changed=origin/main   only links that are new since that
//                                                             commit (what a branch push runs)
//   node scripts/check-guide-links.mjs --shard=2/4            one quarter of every link, split by
//                                                             site (the nightly full sweep)
import { readFile, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const CHANGED = arg('changed');
const SHARD = arg('shard'); // "i/n", i from 1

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
// Checked through the wiki API instead of page loads (see wikiApi below).
const isWiki = (u) =>
  /^https:\/\/([a-z]+\.wikivoyage|commons\.wikimedia)\.org\/wiki\/[^?]+$/.test(u);

function linksIn(text, name, into) {
  for (const m of text.matchAll(/"(https?:\/\/[^"\s]+)"/g)) {
    const url = m[1].replace(/#.*/, '');
    if (NOT_PAGES.some((re) => re.test(url))) continue;
    if (!into.has(url)) into.set(url, name);
  }
}

const urls = new Map(); // url -> first file it appears in
const names = (await readdir(dataDir)).filter((n) => n.endsWith('.json') && !SKIP_FILES.has(n));
for (const name of names.sort())
  linksIn(await readFile(new URL(name, dataDir), 'utf8'), name, urls);
const total = urls.size;

if (CHANGED) {
  // Links already in the data at that commit were checked there (and by the nightly sweep).
  const old = new Map();
  for (const name of names) {
    try {
      const text = execFileSync('git', ['show', `${CHANGED}:data/${name}`], {
        encoding: 'utf8',
        maxBuffer: 1 << 28,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      linksIn(text, name, old);
    } catch {
      /* a new file: every link in it is new */
    }
  }
  for (const u of old.keys()) urls.delete(u);
  console.log(`${urls.size} of ${total} links are new since ${CHANGED}`);
}
if (SHARD) {
  // Split by site, so one site's links stay together and are still asked one at a time. Biggest
  // sites first, each to the lightest part so far; Wikivoyage and Commons pages are cheap (API).
  const [i, n] = SHARD.split('/').map(Number);
  const cost = new Map();
  for (const u of urls.keys()) {
    const h = new URL(u).host;
    cost.set(h, (cost.get(h) || 0) + (isWiki(u) ? 0.02 : 1));
  }
  const load = Array(n).fill(0);
  const part = new Map();
  for (const [h, c] of [...cost].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))) {
    const k = load.indexOf(Math.min(...load));
    part.set(h, k);
    load[k] += c;
  }
  for (const u of [...urls.keys()]) if (part.get(new URL(u).host) !== i - 1) urls.delete(u);
  console.log(`Part ${i} of ${n}: ${urls.size} of ${total} links`);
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
      signal: AbortSignal.timeout(20000),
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

async function check(url, tries) {
  let last = '';
  for (let i = 0; i < tries; i++) {
    last = await look(url);
    if (last === 'ok' || last.startsWith('blocked')) return last;
    if (i < tries - 1) await wait([2000, 5000][i] ?? 5000);
  }
  return last;
}

// Same site one link at a time (kind to small servers), up to 12 sites at once. A big site (the
// CDC and travel.gc.ca have over 100 pages each, some slow to answer) is split into runs of 30, so
// it gets a few links at a time instead of holding up the whole check.
async function run(list, tries = 3) {
  const byHost = new Map();
  for (const u of list) {
    const h = new URL(u).host;
    byHost.set(h, [...(byHost.get(h) || []), u]);
  }
  for (const [h, us] of [...byHost]) {
    if (us.length <= 30) continue;
    byHost.delete(h);
    for (let i = 0; i < us.length; i += 30) byHost.set(`${h}#${i}`, us.slice(i, i + 30));
  }
  // Longest runs first, so a big site never starts last.
  const hosts = [...byHost.keys()].sort((a, b) => byHost.get(b).length - byHost.get(a).length);
  const out = new Map();
  // A site that never answered one link gets a single try for its other links: a whole site
  // timing out (canada.ca from US runners) used to cost minutes per link.
  const silent = new Set();
  async function worker() {
    while (hosts.length) {
      for (const u of byHost.get(hosts.shift())) {
        const h = new URL(u).host;
        const r = await check(u, silent.has(h) ? 1 : tries);
        if (/timeout/i.test(r)) silent.add(h);
        out.set(u, r);
        await wait(300);
      }
    }
  }
  await Promise.all(Array.from({ length: 12 }, worker));
  return out;
}

// Wikivoyage and Wikimedia Commons turn away quick page loads (429), so their pages are checked
// through their API, 50 at a time: a page that no longer exists comes back as missing.
async function wikiApi(list) {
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

const [wikiResults, otherResults] = await Promise.all([
  wikiApi([...urls.keys()].filter(isWiki)),
  run([...urls.keys()].filter((u) => !isWiki(u))),
]);
let results = new Map([...wikiResults, ...otherResults]);
const again = [...results]
  .filter(([, r]) => r !== 'ok' && !r.startsWith('blocked'))
  .map(([u]) => u);
if (again.length) {
  console.log(`${again.length} links failed; trying them once more in 30 s`);
  await wait(30000);
  for (const [u, r] of await run(again, 1)) results.set(u, r);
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
