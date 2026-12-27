// Dark mode is an evening (src/night.css): skylines, trip posters, drawn places and the map's towns
// light up in it, and by day nothing of that shows. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const light = (page, on) => page.emulateMedia({ colorScheme: on ? 'dark' : 'light' });
const seen = (page, sel) =>
  page.$$eval(sel, (l) => l.filter((e) => getComputedStyle(e).display !== 'none').length);

test('a skyline lights its windows after dark and puts them out by day', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  await page.waitForSelector('.cityherotext .skyline .sk-moon', { state: 'attached' });
  await page.waitForFunction(() => coreDone);
  const S = '.cityherotext .skyline ';
  await light(page, false);
  assert.equal(await seen(page, S + '.sk-night'), 0);
  assert.equal(await seen(page, S + '.sk-sun'), 1);
  await light(page, true);
  assert.equal(await seen(page, S + '.sk-moon'), 1);
  assert.ok(await seen(page, S + '.sk-lit'));
  assert.equal(await seen(page, S + '.sk-sun'), 0);
  // Pinned to light on a dark phone, and the other way round. Saved as the theme button does:
  // the app goes back to the saved choice whenever the phone's own setting changes.
  const pin = (t) =>
    page.evaluate((x) => {
      localStorage.setItem(THEME_KEY, x);
      applyTheme();
    }, t);
  await pin('light');
  assert.equal(await seen(page, S + '.sk-night'), 0);
  await light(page, false);
  await pin('dark');
  assert.equal(await seen(page, S + '.sk-moon'), 1);
  // A printed page is always the day's.
  await page.emulateMedia({ media: 'print' });
  assert.equal(await seen(page, S + '.sk-night'), 0);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the evening is true to the place: midnight sun, rain, and the lean of the moon', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/tromso' });
  const got = await page.evaluate(async () => {
    await Promise.all([skylineLoad(), ...['tromso', 'mumbai', 'sydney', 'mecca'].map(loadCity)]);
    const at = (id, m) => skylineSvg(id, C[id].skyline, '', citySeason(C[id], m)),
      moon = (svg) => /sk-moon"[^>]*rotate\((-?[\d.]+)\)/.exec(svg)?.[1];
    return {
      june: moon(at('tromso', 6)),
      up: at('tromso', 6).includes('sk-up'),
      wet: moon(at('mumbai', 7)),
      south: Number(moon(at('sydney', 9))),
      north: Number(moon(at('mecca', 3))),
    };
  });
  assert.equal(got.june, undefined, 'no moon under the midnight sun');
  assert.ok(got.up);
  assert.equal(got.wet, undefined, 'no moon through the monsoon');
  assert.ok(got.south > 90 && got.north < 90, 'it leans the other way south of the line');
  await page.context().close();
});

test('a trip poster changes over with the page; the one to send stays the day’s', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/trip',
    state: { trip: ['tokyo', 'kyoto'], startDate: '2027-07-10' },
  });
  const drawn = () =>
    page.waitForFunction(() =>
      document.querySelector('.tripcover img.poster:not([data-poster])')?.src.startsWith('blob:'),
    );
  const src = () => page.$eval('.tripcover img.poster', (i) => i.src);
  await drawn();
  const day = await src();
  await light(page, true);
  await page.waitForFunction(
    (d) =>
      document.querySelector('.tripcover img.poster').dataset.poster ||
      document.querySelector('.tripcover img.poster').src !== d,
    day,
  );
  await drawn();
  const eve = await src();
  assert.notEqual(eve, day);
  // Dark enough to look at in bed, and the Kaaba is black at any hour.
  const lum = await page.evaluate(async () => {
    const mean = async (ids, eveOn, shape = 'land') => {
      const s = poSpec({
          key: 'k',
          cities: ids.map((id) => ({ id, days: 3 })),
          from: '2027-07-10',
        }),
        c = await poDraw(s, shape, 60, eveOn),
        d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let t = 0;
      for (let i = 0; i < d.length; i += 4) t += d[i] + d[i + 1] + d[i + 2];
      return t / d.length / 0.75 / 255;
    };
    return {
      day: await mean(['tokyo', 'kyoto'], false),
      eve: await mean(['tokyo', 'kyoto'], true),
      black: /--k:#(\w\w)/.exec(poTown(0, poNight(PO_INKS.noon), true))[1],
      tall: poTag(poSpec({ key: 'k', cities: [{ id: 'tokyo', days: 3 }], from: '' }), 'tall'),
    };
  });
  assert.ok(lum.day > 0.4 && lum.eve < 0.3, JSON.stringify(lum));
  assert.ok(parseInt(lum.black, 16) < 32);
  assert.doesNotMatch(lum.tall, /-eve/);
  // Back to the day's, from the phone.
  await light(page, false);
  await page.waitForFunction((d) => document.querySelector('.tripcover img.poster').src === d, day);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('drawn places and the quiet scenes have an evening of their own', async () => {
  const page = await openApp(browser, origin, { hash: '#/nowhere-at-all' });
  await page.waitForFunction(() => coreDone);
  await page.evaluate(() => {
    const div = document.createElement('div');
    div.className = 'box';
    div.innerHTML =
      placeArt({ id: 'x', name: 'A temple', experienceTypes: ['Spiritual'] }) +
      scene('lost', 'mine');
    document.body.append(div);
  });
  for (const dark of [false, true]) {
    await light(page, dark);
    assert.equal(await seen(page, '.box .pa-moon'), dark ? 1 : 0);
    assert.equal(await seen(page, '.box .pa .sk-day'), dark ? 0 : 1);
    assert.equal(await seen(page, '.mine > .sk-day'), dark ? 0 : 1);
    assert.equal(await seen(page, '.mine > .sk-night'), dark ? 1 : 0);
  }
  await page.context().close();
});
