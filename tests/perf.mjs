// Phone speed check: node tests/perf.mjs [label]
// Opens the built app (dist/) as a mid-range phone on a slow 4G connection (150 ms round trip,
// 1.6 Mbps down, CPU slowed 4x, the Lighthouse mobile profile) and prints:
//   - first visit: when the first paint, the largest paint and a usable page arrive, the bytes sent
//     and how long the main thread was blocked
//   - repeat visit with the offline helper on
//   - how long each tab and a city page take to draw
//   - slow frames while scrolling long pages
//   - memory after the map has been opened a few times
// The server compresses files like GitHub Pages does. Other sites (map tiles, Commons photos)
// are blocked so runs repeat; the app's own photos load.
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { readFile } from 'node:fs/promises';
import { root, chromium } from './helpers.mjs';

const dist = path.join(root, 'dist');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};
const server = http.createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.join(dist, url.endsWith('/') ? url + 'index.html' : url);
  if (!file.startsWith(dist)) return res.writeHead(403).end();
  try {
    let body = await readFile(file);
    const type = types[path.extname(file)] || 'application/octet-stream';
    const head = { 'content-type': type, 'cache-control': 'max-age=600' };
    if (
      /text|json|javascript|svg|manifest/.test(type) &&
      /gzip/.test(req.headers['accept-encoding'] || '')
    ) {
      body = zlib.gzipSync(body, { level: 6 });
      head['content-encoding'] = 'gzip';
    }
    res.writeHead(200, head).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch();
const args = process.argv.slice(2),
  tripOnly = args.includes('--trip'), // only the on-trip pages, for a quick check
  out = { label: args.find((a) => !a.startsWith('--')) || '' };

// A planned Japan + Paris trip (as in shots-qa.mjs), for Today and Ready to go.
const TRIP = {
  trip: ['tokyo', 'kyoto', 'osaka', 'paris'],
  days: { tokyo: 3, kyoto: 2, osaka: 2, paris: 2 },
  startDate: '2027-07-10',
  saved: ['tokyo-sensoji', 'tokyo-meiji', 'tokyo-shibuya', 'kyoto-fushimi', 'kyoto-kiyomizu'],
  stays: {
    tokyo: { label: 'Hotel Gracery Shinjuku', address: 'Kabukicho, Tokyo', lat: 35.69, lon: 139.7 },
  },
};

async function phone({ sw = false, state, clock } = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: sw ? 'allow' : 'block',
  });
  await context.route(
    (u) => u.origin !== origin,
    (r) => r.abort(),
  );
  if (state)
    await context.addInitScript((s) => {
      if (!localStorage.getItem('roam-atlas-v1')) localStorage.setItem('roam-atlas-v1', s);
    }, JSON.stringify(state));
  await context.addInitScript(() => {
    window.__perf = { long: 0, lcp: 0 };
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) window.__perf.long += Math.max(0, e.duration - 50);
    }).observe({ type: 'longtask', buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) window.__perf.lcp = e.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
  });
  const page = await context.newPage();
  if (clock) await page.clock.install({ time: new Date(clock) });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Performance.enable');
  let bytes = 0;
  cdp.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength));
  page.bytes = () => bytes;
  page.cdp = cdp;
  return { context, page };
}

async function load(page, hash = '#/', again = false) {
  const t0 = Date.now();
  // Ready means the real page is drawn and works: not the boot picture, not a loading shape. The
  // browser's load event is not waited for (it also waits on photos and files fetched later).
  if (again) await page.reload({ waitUntil: 'commit' });
  else await page.goto(origin + '/' + hash, { waitUntil: 'commit' });
  await page.waitForFunction(
    () => {
      const app = document.querySelector('#app');
      return app?.children.length > 0 && !app.querySelector('#boot, .skel-page');
    },
    null,
    { timeout: 120000, polling: 50 },
  );
  const ready = Date.now() - t0;
  // Every other page needs the rest of the words and the map library (loadMore, hosted build).
  await page.waitForFunction(() => typeof moreDone === 'undefined' || moreDone, null, {
    timeout: 120000,
    polling: 50,
  });
  const rest = Date.now() - t0;
  await page.waitForTimeout(1500);
  const p = await page.evaluate(() => ({
    fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0,
    lcp: window.__perf.lcp,
    blocked: window.__perf.long,
  }));
  return {
    ready,
    rest,
    fcp: Math.round(p.fcp),
    lcp: Math.round(p.lcp),
    blocked: Math.round(p.blocked),
  };
}

// Time from changing the address to the next drawn frame.
async function draw(page, hash) {
  const long0 = await page.evaluate(() => window.__perf.long);
  const ms = await page.evaluate(
    (h) =>
      new Promise((done) => {
        const t = performance.now();
        location.hash = h;
        requestAnimationFrame(() => setTimeout(() => done(performance.now() - t), 0));
      }),
    hash,
  );
  await page.waitForTimeout(1200);
  const busy = (await page.evaluate(() => window.__perf.long)) - long0;
  return busy > 0 ? `${Math.round(ms)} ms (then ${Math.round(busy)} ms blocked)` : Math.round(ms);
}

// Scroll by finger-sized steps and count frames that took longer than 50 ms.
async function scroll(page) {
  await page.evaluate(() => {
    window.__frames = [];
    let last = performance.now();
    const tick = (t) => {
      window.__frames.push(t - last);
      last = t;
      if (window.__frames.length < 100000) window.__raf = requestAnimationFrame(tick);
    };
    window.__raf = requestAnimationFrame(tick);
  });
  for (let i = 0; i < 30; i++) {
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    cancelAnimationFrame(window.__raf);
    const f = window.__frames.slice(1);
    return {
      frames: f.length,
      slow: f.filter((x) => x > 50).length,
      worst: Math.round(Math.max(...f)),
    };
  });
}

async function heap(page) {
  const { metrics } = await page.cdp.send('Performance.getMetrics');
  const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]));
  return { heapMB: +(m.JSHeapUsedSize / 1e6).toFixed(1), nodes: m.Nodes };
}

if (!tripOnly) {
  const { context, page } = await phone({ sw: true });
  out.firstVisit = { ...(await load(page)), kB: Math.round(page.bytes() / 1024) };
  await page.waitForTimeout(3000);
  const before = page.bytes();
  out.repeatVisit = {
    ...(await load(page, '#/', true)),
    kB: Math.round((page.bytes() - before) / 1024),
  };
  await context.close();
}
if (!tripOnly) {
  const { context, page } = await phone();
  await load(page);
  out.switch = {};
  for (const h of [
    '#/map',
    '#/feed',
    '#/saved',
    '#/trip',
    '#/',
    '#/city/kyoto',
    '#/city/tokyo?tab=food',
    '#/budget',
    '#/map',
    '#/',
  ])
    out.switch[h in out.switch ? h + ' again' : h] = await draw(page, h);
  out.scroll = {};
  for (const h of ['#/', '#/city/kyoto', '#/feed']) {
    await draw(page, h);
    await page.evaluate(() => scrollTo(0, 0));
    out.scroll[h] = await scroll(page);
  }
  await draw(page, '#/');
  out.memory = { home: await heap(page) };
  for (const n of [1, 4]) {
    for (let i = 0; i < n; i++) {
      await draw(page, '#/map');
      await draw(page, '#/city/osaka');
    }
    await draw(page, '#/');
    await page.cdp.send('HeapProfiler.collectGarbage');
    out.memory['homeAfterMap' + (n === 1 ? '1x' : '5x')] = await heap(page);
  }
  await context.close();
}
{
  // During the trip: Today on the trip page, then Ready to go a few weeks before.
  const { context, page } = await phone({ state: TRIP, clock: '2027-07-11T10:00:00' });
  await load(page, '#/city/tokyo');
  out.onTrip = {};
  for (const h of [
    '#/trip',
    '#/',
    '#/city/kyoto?tab=arrival',
    '#/city/paris?tab=arrival',
    '#/trip',
  ])
    out.onTrip[h in out.onTrip ? h + ' again' : h] = await draw(page, h);
  await context.close();
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
server.close();
