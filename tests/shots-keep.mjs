// Pictures of the copy sheets (src/keep.js) on a phone, a small dark phone and a laptop.
//   node tests/shots-keep.mjs <folder>        (after npm run build)
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium, serveDist, openApp } from './helpers.mjs';

const out = process.argv[2] || '/tmp/shots-keep';
await mkdir(out, { recursive: true });
const { server, origin } = await serveDist(),
  browser = await chromium.launch(),
  state = {
    trip: ['kyoto', 'osaka', 'hiroshima'],
    days: { kyoto: 3, osaka: 2, hiroshima: 2 },
    startDate: '2031-07-10',
    saved: ['kyoto-fushimi', 'kyoto-gion', 'kyoto-nijo'],
    notes: { kyoto: 'Ask about the garden', 'kyoto-gion': 'Go at dusk' },
    stays: { kyoto: { label: 'Gion inn', address: '1 Gion, Kyoto', lat: 35.0, lon: 135.77 } },
  };
const SIZES = [
  ['phone', { width: 390, height: 844 }],
  ['small-dark', { width: 320, height: 640 }],
  ['laptop', { width: 1280, height: 800 }],
];
await Promise.all(
  SIZES.map(async ([size, viewport]) => {
    const page = await openApp(browser, origin, { state, viewport, hash: '#/trip' });
    const shot = async (name) => {
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(out, `${name}-${size}.png`) });
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (wide > 0) console.log(name, size, 'scrolls sideways by', wide);
    };
    await page.evaluate((dark) => {
      if (dark) document.documentElement.dataset.theme = 'dark';
      localStorage.setItem(
        'tr-tickets',
        JSON.stringify([
          {
            id: 'tabc1234567',
            kind: 'train',
            title: 'Haruka 12',
            day: '2031-07-10',
            at: '11:00',
            imgs: [],
          },
        ]),
      );
      document.querySelector('.toast')?.remove();
      rerenderTrip();
    }, size === 'small-dark');
    await shot('offer');
    await page.evaluate(() => kpSheet());
    await page.waitForSelector('[data-action="kp-save"]:not([disabled])');
    await shot('sheet');
    await page.evaluate(() => ((kpOut.done = 'Saved'), kpShow()));
    await shot('saved');
    await page.evaluate(() =>
      kpTake(
        kpCheck({
          app: 'Tandem Roads',
          schema: 2,
          at: '2026-12-01T10:00:00Z',
          keys: { 'roam-atlas-v1': JSON.stringify({ ...S, notes: { osaka: 'x' } }) },
        }),
      ),
    );
    await shot('take');
    await page.evaluate(async () => {
      const keys = kpNow();
      for (const h of [5, 29, 53, 77]) {
        const at = new Date(Date.now() - h * 36e5).toISOString();
        await kpTx('readwrite', (s) => s.put({ at, keys }, at));
      }
      await kpEarlier();
    });
    await shot('earlier');
    await page.evaluate(
      () => (closeModal(), unsaved.add('roam-atlas-v1'), brFlag(), kpUnsavedSheet()),
    );
    await shot('unsaved');
    if (page.errors.length) console.log(size, page.errors);
  }),
);
await browser.close();
server.close();
