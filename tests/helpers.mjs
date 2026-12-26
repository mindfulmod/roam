// Shared test helpers: a tiny static server over dist/ and a browser page that never
// leaves it (map tiles, photos and fonts on other hosts are blocked, so runs are repeatable).
import http from 'node:http';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const require = createRequire(import.meta.url);
const playwright = require('playwright');
// ENGINE=webkit runs the same tests in Safari's engine, on pages that say they are an iPhone.
// The name stays `chromium` so every test file works in both without a change.
export const IPHONE = process.env.ENGINE === 'webkit';
export const chromium = IPHONE ? playwright.webkit : playwright.chromium;

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

let cut = false; // no signal, in Safari's engine
export async function serveDist() {
  const server = http.createServer(async (req, res) => {
    if (cut) return req.socket.destroy();
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.join(dist, url.endsWith('/') ? url + 'index.html' : url);
    if (!file.startsWith(dist)) return res.writeHead(403).end();
    try {
      const body = await readFile(file);
      res.writeHead(200, {
        'content-type': types[path.extname(file)] || 'application/octet-stream',
      });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
}

// No signal, or signal again. Playwright's own offline switch also stops Safari's engine from asking
// the app's offline helper (sw.js), which a real iPhone does ask, so there the server goes silent.
export async function setOffline(page, off) {
  if (IPHONE) cut = off;
  else await page.context().setOffline(off);
}
// Safari's engine calls a request the page left behind (a reload mid-fetch), and every photo that
// can't be fetched with no signal, an error of the page. So it does a kept poster (src/posters.js) that
// was still being read when the page was reloaded: "Context is stopped", on a page that is gone.
export const isNoise = (e) =>
  IPHONE &&
  /due to access control checks|respondWith received an error|^(Error: )?Cannot load http|Cache API operation failed: Context is stopped/.test(
    String(e),
  );

export const PHONE = { width: 390, height: 844 };

// A page on the built app. `state` is written to localStorage before the app starts.
// `allow` lists other origins the page may reach (a real local accounts project, in
// tests/e2e/browser.e2e.mjs). `keep` is what else the phone holds, by its key; `now` sets the clock before
// the page opens, so no test has to open it twice (Safari's engine at times gives up on a reload
// that comes while the page is still fetching). Collects uncaught errors in page.errors.
export async function openApp(
  browser,
  origin,
  {
    state,
    keep,
    now,
    viewport = PHONE,
    hash = '#/',
    sw = false,
    backend,
    session,
    allow = [],
    tz,
    textScale,
    motion = false,
    touch = viewport.width < 800,
  } = {},
) {
  cut = false;
  // Reduced motion turns off the page's smooth scrolling, which otherwise races Playwright's own
  // scroll-into-view and leaves clicks below the fold retrying forever.
  const context = await browser.newContext({
    viewport,
    hasTouch: touch,
    reducedMotion: motion ? 'no-preference' : 'reduce',
    // Large text: a phone's text-size setting (Android Chrome scales every font this way).
    ...(textScale ? { isMobile: true } : {}),
    ...(IPHONE && viewport.width < 800
      ? { isMobile: true, userAgent: playwright.devices['iPhone 15'].userAgent }
      : {}),
    ...(tz ? { timezoneId: tz } : {}),
    // The offline helper is off unless a test is about it: it would answer requests that
    // tests slow down or block on purpose.
    serviceWorkers: sw ? 'allow' : 'block',
  });
  await context.route(
    (u) => u.origin !== origin && !allow.includes(u.origin),
    (r) => r.abort(),
  );
  // Accounts switched on, against the stand-in in tests/fake-backend.mjs; optionally signed in.
  if (backend) {
    const { useBackend } = await import('./fake-backend.mjs');
    await useBackend(context, backend);
  }
  if (session)
    await context.addInitScript((s) => {
      if (!sessionStorage.getItem('test-session')) {
        localStorage.setItem('tandem-session-v1', JSON.stringify(s));
        sessionStorage.setItem('test-session', '1');
      }
    }, session);
  // Large text goes into the page itself, so it is there before the app's first line runs.
  if (textScale)
    await context.route(
      (u) => u.origin === origin && (u.pathname === '/' || u.pathname === '/index.html'),
      async (r) => {
        const res = await r.fetch();
        const css = `html{-webkit-text-size-adjust:${textScale}%!important;text-size-adjust:${textScale}%!important}`;
        r.fulfill({
          response: res,
          body: (await res.text()).replace('<head>', `<head><style>${css}</style>`),
        });
      },
    );
  if (state !== undefined)
    await context.addInitScript((s) => {
      if (!sessionStorage.getItem('test-seeded')) {
        localStorage.setItem('roam-atlas-v1', typeof s === 'string' ? s : JSON.stringify(s));
        sessionStorage.setItem('test-seeded', '1');
      }
    }, state);
  if (keep)
    await context.addInitScript((k) => {
      if (sessionStorage.getItem('test-kept')) return;
      for (const [key, v] of Object.entries(k)) localStorage.setItem(key, JSON.stringify(v));
      sessionStorage.setItem('test-kept', '1');
    }, keep);
  const page = await context.newPage();
  if (now) await page.clock.install({ time: new Date(now) });
  // TEST_SLOW=4 runs every page at a quarter of this machine's speed, to bring out timing races
  // a slow CI runner meets but a fast laptop never does.
  if (process.env.TEST_SLOW && !IPHONE) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.TEST_SLOW) });
  }
  page.errors = [];
  page.on('pageerror', (e) => isNoise(e) || page.errors.push(String(e.stack || e)));
  // Anything the page's security policy refuses counts as an error too.
  page.on('console', (m) => {
    if (/Content Security Policy/i.test(m.text())) page.errors.push(m.text());
  });
  await page.goto(origin + '/' + hash);
  await drawn(page);
  return page;
}

// The page has drawn its screen: not empty, and not the grey loading shape (.skel-page) that
// every page but home shows until the rest of the app's code and words arrive (route() in
// 10-router.js). A fast machine has them before the first draw, a slow CI runner often does not,
// so a test that only waited for "something in #app" raced the real page there.
// What only a tap opens comes in a script after that (TAP_FILES in scripts/app-files.mjs), and a
// tap waits for it. Tests tap and read in one breath, so it is asked for here; `taps: false` for one
// that holds it back. What the app does before it is here: tests/speed.test.mjs.
export async function drawn(page, { taps = true } = {}) {
  await page.waitForFunction(() => {
    const app = document.querySelector('#app');
    return app?.children.length > 0 && !app.querySelector('.skel-page');
  });
  // A test that holds a script back would wait here for ever: say so instead.
  if (taps)
    await page.evaluate(
      () =>
        typeof loadTap === 'function' &&
        Promise.race([
          Promise.allSettled([loadCode(), loadTap()]),
          new Promise((_, no) =>
            setTimeout(() => no(Error('the last script never came: { taps: false }?')), 30000),
          ),
        ]),
    );
}

// Go to another screen of the single-page app and let it draw: at least 350 ms, as before, and
// until it is past its loading shape however slow the machine is.
export async function go(page, hash, opts) {
  await page.evaluate((h) => {
    location.hash = h;
  }, hash);
  await Promise.all([page.waitForTimeout(350), drawn(page, opts)]);
}

// Ready to go keeps rows that aren't due yet in a "Later" fold and ticked ones in "Done":
// open the card and both folds so any row can be tapped.
export const openReady = (page) =>
  page.evaluate(() => {
    for (const d of document.querySelectorAll('.rd-ready, .rd-fold')) d.open = true;
  });
