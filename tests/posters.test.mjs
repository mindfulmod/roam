// Browser checks for the drawn poster of a trip (src/poster.js, src/posters.js): the same trip has
// the same poster, two trips never do, and a photo a traveller took goes before it. Run
// `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, serveDist, openApp, go, root } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const PLAN = {
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 5, kyoto: 4 },
  startDate: '2027-07-10',
  people: 2,
};
const drawn = (page, at = '') =>
  page.waitForFunction(
    (sel) => document.querySelector(sel)?.src.startsWith('blob:'),
    `${at} img.poster:not([data-poster])`.trim(),
  );
const app = async (opts) => {
  const page = await openApp(browser, origin, opts);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  return page;
};

test('the same trip always has the same poster, and no two trips share one', async () => {
  const page = await app({ hash: '#/' });
  const got = await page.evaluate(async () => {
    const spec = (cities, from) =>
        poSpec({ key: 'x', cities: cities.map((id) => ({ id, days: 3 })), from, more: 2 }),
      art = async (s, shape) => (await poDraw(s, shape, 300)).toDataURL(),
      trips = [
        spec(['tokyo', 'kyoto'], '2027-07-10'),
        spec(['kyoto', 'tokyo'], '2027-07-10'),
        spec(['tokyo', 'kyoto'], '2027-01-10'),
        spec(['tokyo', 'kyoto'], '2028-07-10'),
        spec(['tokyo', 'kyoto', 'osaka'], '2027-07-10'),
        spec(['rome'], ''),
      ];
    const out = { keys: [], pics: [], small: [] };
    for (const t of trips) {
      out.keys.push(poKey(t, 'land'));
      out.pics.push(await art(t, 'land'));
      out.small.push(await art(t, 'small'));
    }
    const again = spec(['tokyo', 'kyoto'], '2027-07-19');
    out.same = poKey(again, 'land') === out.keys[0] && (await art(again, 'land')) === out.pics[0];
    return out;
  });
  assert.ok(got.same, 'the same trip, its first day moved within the month');
  for (const k of ['keys', 'pics', 'small'])
    assert.equal(new Set(got[k]).size, got[k].length, `${k}: all different`);
  assert.deepEqual(page.errors, []);
});

test('it covers the trip page, home and a shared link', async () => {
  const page = await app({ state: PLAN, hash: '#/trip' });
  await drawn(page, '.tripcover');
  assert.equal(await page.locator('.tripcover img').count(), 1);
  assert.match(await page.$eval('.tripcover img', (i) => i.alt), /Tokyo.*Kyoto.*, July$/);
  // Kept on the phone: the next visit has it without drawing.
  await page.waitForFunction(async () => (await (await caches.open('tr-posters')).keys()).length);
  await page.addInitScript(() => {
    window.made = 0;
    const real = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (...x) {
      if (this.width === 1200) window.made++;
      return real.apply(this, x);
    };
  });
  await page.reload();
  await drawn(page, '.tripcover');
  assert.equal(await page.evaluate(() => window.made), 0, 'not drawn twice');
  await go(page, '#/');
  await drawn(page, '.hn-ticket');
  const link = Buffer.from(JSON.stringify({ v: 1, t: ['rome'], d: { rome: 3 }, s: [] })).toString(
    'base64url',
  );
  await go(page, '#/t/j' + link);
  await drawn(page, '.shared-hero');
  assert.deepEqual(page.errors, []);
});

test('the Share tab: the poster with its name under it, saved as a picture', async () => {
  const page = await app({ state: PLAN, hash: '#/trip' });
  await page.click('.triptabs [data-id="share"]');
  await drawn(page, '.po-stage');
  await page.evaluate(() => (navigator.canShare = () => false));
  const wait = page.waitForEvent('download');
  await page.click('[data-action="po-save"]');
  const file = await wait,
    bytes = await readFile(await file.path());
  assert.equal(file.suggestedFilename(), 'trip-poster.jpg');
  assert.deepEqual([...bytes.subarray(0, 2)], [0xff, 0xd8]);
  assert.ok(bytes.length > 40_000);
  assert.deepEqual(page.errors, []);
});

test('a photo you took yourself goes before the poster', async () => {
  const stop = (uid, date, place, photos) => ({
    uid,
    date,
    in: '09:00',
    out: '11:00',
    place,
    note: '',
    photos,
  });
  const page = await app({ hash: '#/' });
  await page.clock.install({ time: new Date('2027-07-20T10:00:00') });
  const open = async (photos, hash) => {
    await page.evaluate(
      async ([log, mine]) => {
        localStorage.setItem('roam-trip-log', JSON.stringify(log));
        if (!mine) return;
        const cv = document.createElement('canvas');
        cv.width = cv.height = 80;
        cv.getContext('2d').fillRect(0, 0, 80, 80);
        await tlpPut('uaaaaaa1', { blob: await new Promise((ok) => cv.toBlob(ok, 'image/jpeg')) });
      },
      [
        {
          v: 1,
          stops: [
            stop('a1', '2027-07-10', 'tokyo-sensoji', photos),
            stop('a2', '2027-07-12', 'kyoto-kiyomizu', []),
          ],
        },
        photos.length > 0,
      ],
    );
    await page.goto(origin + '/' + hash);
    await page.reload();
  };
  await open([], '#/story/my-trip');
  await drawn(page, '.story-hero');
  await open([], '#/');
  await drawn(page, '.wu-nudge');
  await open([{ id: 'uaaaaaa1' }], '#/story/my-trip');
  await page.waitForSelector('.story-hero img.photo');
  assert.equal(await page.locator('.story-hero img.poster').count(), 0);
  await go(page, '#/');
  await page.waitForFunction(() => $('.wu-nudge img.photo')?.src.startsWith('blob:'));
  assert.equal(await page.locator('.wu-nudge img.poster').count(), 0);
  assert.deepEqual(page.errors, []);
});

test('when it cannot be drawn, the place photo is there instead', async () => {
  const page = await app({ hash: '#/' });
  await page.route('**/sky.*.js', (r) => r.abort());
  await page.evaluate((s) => {
    Object.assign(S, s);
    location.hash = '#/trip';
  }, PLAN);
  await page.waitForSelector('.tripcover img.photo');
  assert.equal(await page.locator('.tripcover img.poster').count(), 0);
});

test('Mecca and Medina: no cartoon faces and no pattern', async () => {
  const page = await app({ hash: '#/' });
  await page.waitForFunction(() => tapDone);
  const got = await page.evaluate(async () => {
    const FACE = fcCode(
        'p',
        FC_PARTS.p.map(() => 0),
      ),
      asked = [],
      real = window.fetch;
    window.fetch = (u, ...x) => (asked.push(String(u)), real(u, ...x));
    const who = [{ id: 'a', name: 'Ana', color: '#3f6d8c', face: FACE }],
      spec = (id) => poSpec({ key: 'x', cities: [{ id, days: 3 }], from: '2027-05-10', who }),
      holy = spec('mecca');
    await poDraw(holy, 'land', 300);
    const { country } = C.mecca;
    return {
      holy: holy.who,
      other: spec('rome').who,
      pattern: asked.some((u) => u.includes(landUrl(country))),
    };
  });
  assert.equal(got.holy[0].f, undefined);
  assert.equal(got.holy[0].i, 'A');
  assert.ok(got.other[0].f, 'a face anywhere else');
  assert.equal(got.pattern, false);
});

test('every city can be drawn, and the ones by the sea are real', async () => {
  const seasons = JSON.parse(await readFile(`${root}/data/seasons.json`, 'utf8'));
  assert.equal(new Set(seasons.sea).size, seasons.sea.length);
  const page = await app({ hash: '#/' });
  const bad = await page.evaluate(async (sea) => {
    await skylineLoad();
    const ids = Object.keys(C),
      out = sea.filter((id) => !C[id]);
    for (let i = 0; i < ids.length; i += 40)
      await Promise.all(ids.slice(i, i + 40).map((id) => loadCity(id)));
    for (const [i, id] of ids.entries()) {
      const trip = {
          seed: '2027-03',
          ids: [id],
          cities: [{ c: C[id], m: (i % 12) + 1, main: true }],
          who: [],
        },
        svg = posterSvg(trip, {}, 600, 600);
      if (/NaN|undefined|Infinity/.test(svg)) out.push(id);
      else if (new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('parsererror'))
        out.push(id);
    }
    return out;
  }, seasons.sea);
  assert.deepEqual(bad, []);
});
