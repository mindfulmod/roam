// Pictures of Going home (src/leave.js) for review: node tests/shots-leave.mjs <outdir>
import { chromium, serveDist, openApp } from './helpers.mjs';
const out = process.argv[2] || '/tmp/leave';
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const shot = async (name, hash, sel, { clock, state, dark, prep } = {}) => {
  const page = await openApp(browser, origin, {
    state: {
      budget: { origin: 'toronto', currency: 'CAD' },
      ...(state || {}),
      ...(dark ? { theme: 'dark' } : {}),
    },
    hash,
  });
  if (dark) await page.emulateMedia({ colorScheme: 'dark' });
  if (clock) {
    await page.clock.install({ time: new Date(clock) });
    await page.reload();
  }
  await page.waitForSelector(sel);
  if (prep) await prep(page);
  await page.locator(sel).screenshot({ path: `${out}/${name}.png` });
  await page.close();
};
const JAPAN = {
  trip: ['tokyo', 'kyoto', 'osaka'],
  days: { tokyo: 4, kyoto: 3, osaka: 2 },
  startDate: '2027-07-10',
};
await shot('card-paris', '#/city/paris?tab=arrival', '.leavecard', {
  prep: (p) => p.click('.leavecard details[data-keep="lv-customs"] > summary'),
});
await shot('card-tokyo-dark', '#/city/tokyo?tab=arrival', '.leavecard', { dark: true });
await shot('card-london', '#/city/london?tab=arrival', '.leavecard');
await shot('today-last-day', '#/trip', '.lv-today', {
  clock: '2027-07-20T08:00:00',
  state: JAPAN,
  prep: async (p) => {
    await p.fill('#lv-fly', '18:00');
    await p.dispatchEvent('#lv-fly', 'change');
    await p.click('[data-action="lv-tax"]');
    await p.click('.lv-today details[data-keep="lv-back"] > summary');
  },
});
await shot('today-last-day-dark', '#/trip', '.lv-today', {
  clock: '2027-07-20T08:00:00',
  state: JAPAN,
  dark: true,
});
await browser.close();
server.close();
