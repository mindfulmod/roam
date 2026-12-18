// Pictures of Checking in (src/room.js) on phones, light and dark: the Practical card (Kyoto,
// Marrakech), door notes, My stay with the notes, Ready to go's row and Today's line on arrival.
// `npm run build`, then `node tests/shots-room.mjs [out dir]`.
import { mkdirSync } from 'node:fs';
import { chromium, serveDist, openApp } from './helpers.mjs';

const OUT = process.argv[2] || '/mnt/project-files/polish/room/';
mkdirSync(OUT, { recursive: true });
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const JAPAN = {
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 4, kyoto: 3 },
  startDate: '2027-07-10',
  stays: { kyoto: { lat: 35.0037, lon: 135.7681, label: 'Gion machiya', address: 'Gion, Kyoto' } },
};
const DOOR = {
  at: '4 pm',
  code: '4821',
  phone: '+81 75 000 0000',
  note: 'Key box left of the blue door',
};
const bad = [];
for (const dark of [false, true]) {
  const sfx = dark ? '-dark' : '';
  const open = async (hash, { time, width = 390, door } = {}) => {
    const page = await openApp(browser, origin, {
      state: JAPAN,
      hash,
      viewport: { width, height: 844 },
    });
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    if (door)
      await page.evaluate((d) => localStorage.setItem('rm-door:kyoto', JSON.stringify(d)), door);
    if (time) await page.clock.install({ time: new Date(time) });
    if (time || door) await page.reload();
    return page;
  };
  for (const [id, w] of [
    ['kyoto', 390],
    ['marrakech', 320],
    ['amsterdam', 390],
  ]) {
    const page = await open(`#/city/${id}?tab=arrival&card=room`, { width: w });
    await page.waitForSelector('#qg-room', { state: 'visible' });
    await page.evaluate(() =>
      document.querySelectorAll('#qg-room details').forEach((d) => (d.open = true)),
    );
    await page.locator('#pr-room').screenshot({ path: `${OUT}card-${id}-${w}${sfx}.png` });
    if (id === 'kyoto') {
      await page.click('#qg-room [data-action="rm-door"]');
      await page.waitForSelector('.rm-form');
      await page.fill('#rm-code', '4821');
      await page.fill('#rm-phone', '+81 75 000 0000');
      await page.screenshot({ path: `${OUT}door-sheet${sfx}.png` });
    }
    bad.push(...page.errors);
    await page.context().close();
  }
  let page = await open('#/trip', { time: '2027-06-25T09:00:00', width: 320 });
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() => {
    document.querySelector('.rd-ready').open = true;
    const r = document.querySelector('details[data-keep="rd-room"]');
    r.open = true;
    r.scrollIntoView({ block: 'center' });
  });
  await page
    .locator('details[data-keep="rd-room"]')
    .screenshot({ path: `${OUT}ready-320${sfx}.png` });
  bad.push(...page.errors);
  await page.context().close();
  page = await open('#/trip', { time: '2027-07-14T11:00:00', door: DOOR });
  await page.waitForSelector('.rm-today');
  await page.locator('.rm-today').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}today${sfx}.png` });
  await page.click('.rd-tools [data-action="rd-stay"]');
  await page.waitForSelector('.rm-big');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}my-stay${sfx}.png` });
  bad.push(...page.errors);
  await page.context().close();
}
console.log(bad.length ? bad : 'no errors');
await browser.close();
server.close();
