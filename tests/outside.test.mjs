// What people see outside the app's own screens: the picture a shared link shows, the page for a
// wrong address, the iPhone opening picture and the printed plan. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { chromium, serveDist, openApp, root, setOffline } from './helpers.mjs';
import { LINKS, picFile, HOME } from '../scripts/pictures/links.mjs';
import { OPEN_SIZES, openFile } from '../scripts/pictures/open.mjs';

const dist = path.join(root, 'dist');
const size = (f) => {
  const b = readFileSync(f);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};
let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const STATE = {
  trip: ['kyoto', 'osaka'],
  days: { kyoto: 2, osaka: 1 },
  startDate: '2031-07-10',
  notes: { kyoto: 'Ask about the garden' },
  stays: { kyoto: { label: 'Gion inn', address: '1 Gion, Kyoto', lat: 35, lon: 135.77 } },
};

test('every shared link has its own picture, one for each country', () => {
  const lands = new Set(
    readdirSync(path.join(root, 'data/cities')).map(
      (f) => JSON.parse(readFileSync(path.join(root, 'data/cities', f), 'utf8')).country,
    ),
  );
  const drawn = new Set(LINKS.map((l) => l.country));
  assert.deepEqual(
    [...lands].filter((x) => !drawn.has(x)),
    [],
  );
  for (const l of [HOME, ...LINKS]) {
    const pic = path.join(dist, picFile(l.pic));
    assert.ok(existsSync(pic), `${l.pic}: run node scripts/pictures/draw.mjs links`);
    assert.deepEqual(size(pic), [1200, 630], l.pic);
    // Some chats show no picture above about 300 kB.
    assert.ok(statSync(pic).size < 300e3, l.pic);
    const html = readFileSync(path.join(dist, l.at || '', 'index.html'), 'utf8');
    assert.ok(html.includes(`content="https://tandemroads.com/${picFile(l.pic)}"`), l.pic);
    // An app that opened og:url instead of the link would lose the trip or the invite.
    if (l.at) assert.doesNotMatch(html, /og:url|canonical/, l.pic);
  }
});

test('a shared trip goes by its country and opens in the app', async () => {
  const page = await openApp(browser, origin, { state: STATE, hash: '#/trip' });
  const links = await page.evaluate(async () => {
    const here = tripLinkAt(S.trip),
      code = await packShare(tripPayload());
    return [here, tripLinkAt(['kyoto', 'rome']), linkTo(here, '#/t/' + code)];
  });
  assert.deepEqual(links.slice(0, 2), ['trip/japan', 'trip']);
  await page.goto(links[2]);
  await page.waitForSelector('.shared-page');
  assert.ok(page.url().startsWith(origin + '/#/t/'), page.url());
  assert.match(await page.innerText('.shared-hero h1'), /Kyoto & Osaka/);
  await page.goto(origin + '/join/#/join/abcdefghijklmnopqrstuv?from=Sam');
  await page.waitForURL(origin + '/#/join/abcdefghijklmnopqrstuv?from=Sam');
  assert.deepEqual(page.errors, []);
  // Every country the app knows has the page its links go by.
  const slugs = await page.evaluate(() => [
    ...new Set(CITIES.map((c) => 'trip/' + countrySlug(c.country))),
  ]);
  const have = new Set(LINKS.map((l) => l.at));
  assert.deepEqual(
    slugs.filter((x) => !have.has(x)),
    [],
  );
});

test('a shared link opens with no signal too, once the app is on the phone', async () => {
  const page = await openApp(browser, origin, { state: STATE, sw: true });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await setOffline(page, true);
  await page.goto(origin + '/trip/japan/#/saved');
  await page.waitForURL(origin + '/#/saved');
  await page.waitForSelector('#app h1');
  await setOffline(page, false);
});

test('a wrong address: our own page, and one that only lacks its # goes on', async () => {
  const page = await openApp(browser, origin, {}),
    lost = readFileSync(path.join(dist, '404.html'), 'utf8'),
    asked = [];
  page.on('console', (m) => /Content Security/.test(m.text()) && asked.push(m.text()));
  await page.route(
    (u) => !existsSync(path.join(dist, u.pathname)),
    (r) => r.fulfill({ status: 404, contentType: 'text/html', body: lost }),
  );
  await page.goto(origin + '/nothing-here');
  assert.equal(await page.innerText('h1'), 'This road ends here.');
  assert.equal(await page.locator('svg.scene').count(), 1);
  assert.equal(await page.getAttribute('.btn', 'href'), '/');
  await page.goto(origin + '/city/kyoto');
  await page.waitForURL(origin + '/#/city/kyoto');
  await page.goto(origin + '/trip/atlantis/#/saved');
  await page.waitForURL(origin + '/#/saved');
  assert.deepEqual(asked, []);
});

test('the iPhone opening picture: one for each screen, at its exact size', () => {
  const html = readFileSync(path.join(dist, 'index.html'), 'utf8');
  for (const s of OPEN_SIZES)
    for (const dark of [false, true]) {
      const f = openFile(s, dark);
      assert.ok(html.includes(`href="${f}"`), f);
      assert.deepEqual(size(path.join(dist, f)), [s[0] * s[2], s[1] * s[2]], f);
    }
});

test('the printed plan: only the sheet, with each day, stay and place', async () => {
  const page = await openApp(browser, origin, {
    state: STATE,
    hash: '#/trip',
    viewport: { width: 1100, height: 800 },
  });
  await page.waitForSelector('.trippage');
  await page.evaluate(() => {
    window.print = () => (window.printed = document.title);
    document.documentElement.dataset.theme = 'dark';
    return loadOwn().then(() => ppPrintTrip());
  });
  await page.emulateMedia({ media: 'print' });
  assert.match(await page.evaluate(() => window.printed), /Kyoto and Osaka · Tandem Roads/);
  assert.equal(await page.locator('#app').isVisible(), false);
  assert.equal(await page.locator('.skip-link').isVisible(), false);
  const text = await page.innerText('#pp');
  for (const x of [/Gion inn, 1 Gion/, /Ask about the garden/, /Kyoto to Osaka/, /110 police/])
    assert.match(text, x);
  assert.equal(await page.locator('#pp .pp-stone').count(), 4);
  assert.equal(await page.locator('#pp .skyline').count(), 2);
  assert.ok((await page.locator('#pp .pp-tick').count()) >= 3);
  // Dark on the phone, still ink on white paper.
  assert.equal(await page.$eval('#pp h1', (e) => getComputedStyle(e).color), 'rgb(34, 32, 29)');
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await page.waitForFunction(() => !document.body.classList.contains('pp-on'));
  assert.equal(await page.locator('#pp').isVisible(), false);
  assert.deepEqual(page.errors, []);
});
