// Pictures of travel days (src/moveday.js) for review: node tests/shots-moveday.mjs <outdir>
import { chromium, serveDist, openApp } from './helpers.mjs';
const out = process.argv[2] || '/tmp/moveday';
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const shot = async (name, hash, sel, { clock, state, dark, prep, viewport } = {}) => {
  const page = await openApp(browser, origin, {
    state: {
      budget: { origin: 'toronto', currency: 'CAD' },
      ...(state || {}),
      ...(dark ? { theme: 'dark' } : {}),
    },
    hash,
    ...(viewport ? { viewport } : {}),
  });
  if (dark) await page.emulateMedia({ colorScheme: 'dark' });
  if (clock) {
    await page.clock.install({ time: new Date(clock) });
    await page.reload();
  }
  await page.waitForSelector(sel);
  if (prep) await prep(page);
  await page
    .locator(sel)
    .first()
    .screenshot({ path: `${out}/${name}.png` });
  await page.close();
};
const JAPAN = {
  trip: ['tokyo', 'kyoto', 'osaka'],
  days: { tokyo: 4, kyoto: 3, osaka: 2 },
  startDate: '2027-07-10',
};
await shot('today-travel-day', '#/trip', '.tv-today', {
  clock: '2027-07-14T08:00:00',
  state: JAPAN,
});
await shot('today-travel-day-time', '#/trip', '.tv-today', {
  clock: '2027-07-14T08:00:00',
  state: JAPAN,
  dark: true,
  prep: async (p) => {
    await p.fill('[data-tv-time]', '10:30');
    await p.dispatchEvent('[data-tv-time]', 'change');
  },
});
await shot('today-small-phone', '#/trip', '.tv-today', {
  clock: '2027-07-14T08:00:00',
  state: JAPAN,
  viewport: { width: 320, height: 640 },
});
await shot('day-before', '#/trip', '.rd-today', { clock: '2027-07-13T09:00:00', state: JAPAN });
await shot('plan-kyoto-osaka', '#/trip', '.transferday >> nth=1', {
  clock: '2027-06-01T09:00:00',
  state: JAPAN,
  prep: (p) => p.locator('.transferday').nth(1).locator('.tv-fold > summary').click(),
});
await shot('ready-seats', '#/trip', '.rd-ready', {
  clock: '2026-12-09T09:00:00',
  state: JAPAN,
  prep: async (p) => {
    await p.click('.rd-ready > summary');
    await p.click('details[data-keep="rd-seats"] > summary');
  },
});
await browser.close();
server.close();
