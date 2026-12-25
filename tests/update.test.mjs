// The app updated while a phone holds the version before (src/sw.js, appRenew in app/01-core.js):
// a page left open asks for files that are gone, and a trip kept for no signal has its cities under
// their earlier names. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { chromium, drawn, go, root, isNoise, IPHONE, PHONE } from './helpers.mjs';

const TYPES = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript',
  css: 'text/css',
  json: 'application/json',
  svg: 'image/svg+xml',
};
const STATE = {
  trip: ['kyoto', 'osaka'],
  days: { kyoto: 2, osaka: 2 },
  startDate: '2031-07-10',
  saved: ['kyoto-fushimi'],
};
// The next version, made of this one: every versioned file has its name turned round, and the name it
// had is gone. (The places file stays: its name is in the page's own signed script.)
const NAME = /\b((?:city\/[a-z0-9-]+|app|data|late|town|own|more)\.)([0-9a-f]{10})(?=\.js)/g,
  turned = (s) => s.replace(NAME, (_, a, b) => a + [...b].reverse().join(''));
async function site() {
  const s = { next: false, hold: null, gone: 0 };
  s.server = http.createServer(async (req, res) => {
    const at = decodeURIComponent(new URL(req.url, 'http://x').pathname),
      file = at.endsWith('/') ? at + 'index.html' : at,
      ext = path.extname(file).slice(1);
    if (s.hold?.test(at)) return; // no answer comes
    try {
      let body = await readFile(path.join(root, 'dist', s.next ? turned(file) : file));
      if (s.next && /^(html|js)$/.test(ext)) {
        body = turned(String(body));
        if (file === '/sw.js') body = body.replace(/const VERSION\s*=\s*"/, '$&next-');
      }
      res.writeHead(200, { 'content-type': TYPES[ext] || 'application/octet-stream' }).end(body);
    } catch {
      s.gone++;
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => s.server.listen(0, '127.0.0.1', r));
  s.origin = `http://127.0.0.1:${s.server.address().port}`;
  return s;
}

let browser;
before(async () => (browser = await chromium.launch()));
after(() => browser?.close());

// A phone that opened the version before, its trip's two cities kept.
async function phone(sw) {
  const s = await site(),
    context = await browser.newContext({
      viewport: PHONE,
      hasTouch: true,
      reducedMotion: 'reduce',
      serviceWorkers: sw ? 'allow' : 'block',
    });
  await context.route(
    (u) => u.origin !== s.origin,
    (r) => r.abort(),
  );
  await context.addInitScript((x) => {
    if (!localStorage.getItem('roam-atlas-v1'))
      localStorage.setItem('roam-atlas-v1', JSON.stringify(x));
  }, STATE);
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => isNoise(e) || page.errors.push(String(e.stack || e)));
  const words = () => page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  await page.goto(s.origin + '/#/trip');
  await drawn(page);
  await words();
  const end = async () => {
    assert.deepEqual(page.errors, []);
    await context.close();
    s.server.closeAllConnections();
    s.server.close();
  };
  return { s, page, context, words, end };
}
const version = (page) => page.evaluate(() => DETAIL.lisbon);

test('left open through an update: a city it can not get any more brings the new version', async () => {
  const { s, page, end } = await phone(false),
    was = await version(page);
  s.next = true;
  await page.evaluate(() => (location.hash = '#/city/lisbon'));
  await page.waitForFunction((v) => typeof DETAIL !== 'undefined' && DETAIL.lisbon !== v, was);
  await drawn(page);
  assert.match(await page.innerText('h1'), /Lisbon/);
  assert.deepEqual(await page.evaluate(() => S.trip), STATE.trip);
  await end();
});

test('left open through an update: never in circles, and nothing unsaved is thrown away', async () => {
  const { s, page, end } = await phone(false);
  s.next = true;
  // A moment ago already: it asks instead.
  await page.evaluate(() => {
    window.before = true;
    sessionStorage.setItem('tr-renewed', String(Date.now()));
  });
  await go(page, '#/city/lisbon');
  assert.match(await page.innerText('#app'), /newer version/);
  assert.ok(await page.evaluate(() => window.before));
  await page.click('[data-action="retry"]');
  await page.waitForFunction(() => !window.before && typeof DETAIL !== 'undefined');
  await drawn(page);
  assert.match(await page.innerText('h1'), /Lisbon/);
  // Something only on the screen: the page stays.
  s.next = false;
  await page.evaluate(() => {
    window.before = true;
    sessionStorage.clear();
    unsaved.add('x');
  });
  await go(page, '#/city/porto');
  assert.match(await page.innerText('#app'), /newer version/);
  assert.ok(await page.evaluate(() => window.before));
  await page.evaluate(() => unsaved.clear());
  await end();
});

test(
  'updated, then no signal before the trip was kept again: its cities open from the version before',
  { skip: IPHONE && 'needs the browser’s own offline switch' },
  async () => {
    const { s, page, context, words, end } = await phone(true),
      kept = (n) =>
        page.waitForFunction(
          async (k) =>
            (await (await caches.open('tr-files')).keys()).filter((r) => /\/city\//.test(r.url))
              .length >= k,
          n,
          { polling: 200 },
        );
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await drawn(page);
    await words();
    await kept(2);
    s.next = true;
    s.hold = /^\/city\//;
    await page.goto(s.origin + '/?again#/saved');
    await page.waitForFunction(
      async () =>
        (await caches.keys())
          .filter((k) => /^tr-shell/.test(k))
          .join()
          .includes('next'),
      null,
      { polling: 200 },
    );
    await context.setOffline(true);
    await page.goto(s.origin + '/#/trip');
    await page.reload();
    await drawn(page);
    for (const [id, name] of [
      ['osaka', /Osaka|大阪/],
      ['kyoto', /Kyoto/],
    ]) {
      await go(page, '#/city/' + id);
      assert.match(await page.innerText('h1'), name);
    }
    // Back in reach: the new ones are kept and the earlier ones let go, one of each.
    s.hold = null;
    await context.setOffline(false);
    await page.reload();
    await drawn(page);
    await words();
    await go(page, '#/trip');
    await page.waitForFunction(
      async () => {
        const l = (await (await caches.open('tr-files')).keys())
          .map((r) => r.url)
          .filter((u) => /\/city\/(kyoto|osaka)\./.test(u));
        return l.length === 2 && l.every((u) => Object.values(DETAIL).some((d) => u.endsWith(d)));
      },
      null,
      { polling: 200 },
    );
    await end();
  },
);
