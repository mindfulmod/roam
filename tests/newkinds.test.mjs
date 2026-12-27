// The newest kinds of trip, pushed where they once gave way (27 Dec 2026): a cruise at sea with no
// signal, a change of mind in the cruise sheet, a walk with a number in its name, a trip sent as a
// link, a van that has to be back before the depot shuts. Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, setOffline } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const port = (p, go, at, to) => ({ p, n: '', go, at, to, back: '' }),
  budget = { origin: 'toronto', currency: 'CAD' },
  CRUISE = {
    trip: ['barcelona'],
    days: { barcelona: 5 },
    startDate: '2027-05-07',
    people: 2,
    budget,
    cruise: {
      on: true,
      ship: 'Test Ship',
      city: 'barcelona',
      p: 'barcelona',
      day: '2027-05-08',
      gap: 1,
      board: '',
      sail: '17:00',
      off: '08:00',
      fare: 4000,
      ports: [port('marseille', 'marseille', '09:00', '19:00'), { sea: true }],
    },
  },
  VAN = {
    trip: ['christchurch', 'wanaka', 'queenstown'],
    days: { christchurch: 2, wanaka: 2, queenstown: 2 },
    back: 'christchurch',
    startDate: '2027-02-10',
    people: 2,
    budget,
    van: { on: true, bed: true, last: true },
  };
async function phone(state, { hash = '#/trip', now = '2026-12-27T15:00:00Z', ...o } = {}) {
  const page = await openApp(browser, origin, { state, hash, now, tz: 'Europe/Madrid', ...o });
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone && tapDone);
  if (hash === '#/trip') await page.waitForSelector('.trippage .tripcover');
  return page;
}
const read = (page, f, x) => page.evaluate(f, x);
const tap = (page, sel) => read(page, (s) => document.querySelector(s).click(), sel);
const text = (page, sel) =>
  read(page, (s) => document.querySelector(s)?.textContent.replace(/\s+/g, ' ') || '', sel);
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};

test('Alta Via 1 is still on the trip after the app is opened again', async () => {
  const page = await phone(
    {
      trip: ['dolomites'],
      days: { dolomites: 12 },
      startDate: '2027-07-09',
      budget,
      walks: ['av1'],
    },
    { keep: { 'tr-av1': { on: true, gap: 1 } } },
  );
  assert.deepEqual(await read(page, () => cmnLive().map((x) => x.id)), ['av1']);
  await read(page, () => persist());
  await page.reload();
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  assert.deepEqual(await read(page, () => [S.walks, cmnLive().length]), [['av1'], 1]);
  await done(page);
});

test('at sea with no signal: the ports are kept with the trip, and it opens', async () => {
  const page = await phone(CRUISE, { sw: true, now: '2027-05-08T09:00:00+02:00' });
  await page.waitForFunction(() => offReady(), null, { timeout: 40000 });
  assert.match(
    await read(page, () => JSON.parse(localStorage.getItem('tr-offline-v1')).key),
    /marseille/,
  );
  await setOffline(page, true);
  await page.reload();
  await page.waitForSelector('.trippage .tripcover');
  assert.equal(await read(page, () => cityReady('marseille')), true);
  await setOffline(page, false);
  await done(page);
});

test('a port whose details never came does not keep the trip shut', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  const file = await read(page, () => DETAIL.marseille);
  await page.context().close();
  const context = await browser.newContext({ reducedMotion: 'reduce' }),
    p = await context.newPage(),
    errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await context.route(
    (u) => u.origin !== origin || u.pathname.endsWith(file.split('/').pop()),
    (r) => r.abort(),
  );
  await context.addInitScript(
    (s) => localStorage.setItem('roam-atlas-v1', s),
    JSON.stringify(CRUISE),
  );
  await p.goto(origin + '/#/trip');
  await p.waitForSelector('.trippage .daycard');
  assert.match(await p.textContent('#day-plans'), /Marseille/);
  // What is changed meanwhile is kept, too.
  await p.waitForFunction(() => tapDone);
  await p.click('.wg-pace[data-action="cz-open"]');
  await p.fill('#cz-ship', 'Another Ship');
  await p.dispatchEvent('#cz-ship', 'change');
  assert.equal(
    await p.evaluate(() => JSON.parse(localStorage.getItem('roam-atlas-v1')).cruise.ship),
    'Another Ship',
  );
  assert.deepEqual(errors, []);
  await context.close();
});

test('another mind about where it ends: the city it brought along leaves again', async () => {
  const page = await phone(CRUISE);
  await tap(page, '[data-action="cz-open"]');
  const end = async (id) => {
    await page.selectOption('#cz-end', id);
    return read(page, () => S.trip);
  };
  assert.deepEqual(await end('venice-ravenna'), ['barcelona', 'venice']);
  assert.deepEqual(await end('civitavecchia'), ['barcelona', 'rome']);
  assert.deepEqual(await end(''), ['barcelona']);
  await done(page);
});

test('a trip with no port: no made-up week, and a pasted cruise brings its city', async () => {
  const page = await phone({
    trip: ['kyoto'],
    days: { kyoto: 3 },
    startDate: '2027-05-01',
    budget,
  });
  await tap(page, '[data-action="cz-open"]');
  assert.equal(await page.locator('[data-action="cz-week"]').count(), 0);
  await page.fill(
    '#cz-paste',
    'Sat 8 May 2027 Barcelona 17:00\nSun 9 May Marseille 09:00 19:00\nMon 10 May Barcelona 08:00',
  );
  await tap(page, '[data-action="cz-read"]');
  assert.deepEqual(
    await read(page, () => [S.trip, S.cruise.city, tkFirstDay('barcelona'), czWarn()]),
    [['kyoto', 'barcelona'], 'barcelona', '2027-05-07', []],
  );
  // Taken out by hand: said, and one tap brings it back.
  await read(page, () => {
    closeModal();
    toggleTrip('barcelona', true);
  });
  await page.waitForSelector('.wg-warn', { state: 'attached' });
  assert.match(await text(page, '.wg-warn'), /It sails from Barcelona\. Add Barcelona/);
  await tap(page, '[data-action="cz-fix"]');
  assert.deepEqual(await read(page, () => [S.trip, czWarn()]), [['kyoto', 'barcelona'], []]);
  await done(page);
});

test('“Another port”, before its name is typed, breaks nothing', async () => {
  const page = await phone(CRUISE);
  await tap(page, '[data-action="cz-open"]');
  await page.selectOption('#cz-p-1', 'other');
  await page.reload();
  await page.waitForSelector('.trippage .daycard');
  await page.waitForFunction(() => moreDone && tapDone);
  assert.match(await text(page, '#day-plans'), /A port/);
  await tap(page, '[data-action="cz-open"]');
  await page.fill('#cz-n-1', 'Porto Test');
  await page.dispatchEvent('#cz-n-1', 'change');
  await page.waitForFunction(() =>
    /Porto Test/.test(document.querySelector('#day-plans').textContent),
  );
  await done(page);
});

test('the last city out takes the ship with it, and Undo brings both', async () => {
  const page = await phone(CRUISE);
  await read(page, () => toggleTrip('barcelona'));
  assert.deepEqual(await read(page, () => [S.trip, S.cruise]), [[], { on: false }]);
  await tap(page, '.toast button');
  assert.deepEqual(await read(page, () => [S.trip, S.cruise.ship]), [['barcelona'], 'Test Ship']);
  await done(page);
});

test('on hold, the ship still sails on the same day of the stay', async () => {
  const page = await phone(CRUISE);
  const sails = () => read(page, () => citySchedule(C.barcelona).bins.findIndex((b) => b.cz));
  await read(page, () => {
    S.startDate = '2027-05-06';
    S.days.barcelona = 6;
    persist();
  });
  assert.equal(await sails(), 2);
  await read(page, () => {
    Object.assign(S, { hold: 'hold:2027-05-06', startDate: '' });
    persist();
  });
  assert.equal(await sails(), 2);
  await done(page);
});

test('“Come a day sooner” for the ship leaves a day set by hand on its date', async () => {
  const page = await phone({
    ...CRUISE,
    startDate: '2027-05-08',
    agreed: { barcelona: { 5: [['barcelona-sagrada-familia', '10:00']] } },
  });
  await tap(page, '[data-action="cz-fix"][data-id="sooner"]');
  const at = () => read(page, () => [S.startDate, Object.keys(S.agreed.barcelona)]);
  assert.deepEqual(await at(), ['2027-05-07', ['6']]);
  await tap(page, '.toast button');
  assert.deepEqual(await at(), ['2027-05-08', ['5']]);
  await done(page);
});

test('sent as a link, a cruise is a cruise, without what it cost, and a van trip has its van', async () => {
  let page = await phone(CRUISE);
  const link = () => read(page, async () => '#/t/' + (await packShare(tripPayload())));
  const sea = await link();
  assert.equal(await read(page, () => 'fare' in tripPayload().w.cruise), false);
  await done(page);
  page = await phone(VAN);
  const road = await link();
  await done(page);
  // Opened by someone with a cruise of their own: theirs stays theirs.
  page = await phone(CRUISE, { hash: road });
  await page.waitForSelector('.shared-hero');
  assert.match(await text(page, '.shared-hero'), /10 days.*by camper van/);
  assert.equal(await read(page, () => S.cruise.ship), 'Test Ship');
  await done(page);
  page = await phone({ budget }, { hash: sea });
  await page.waitForSelector('.shared-hero');
  assert.match(await text(page, '.shared-hero'), /a cruise/);
  await tap(page, '[data-action="shared-take"]');
  await page.waitForSelector('.trippage .cz-road, .trippage .wg-pace');
  assert.deepEqual(await read(page, () => [S.cruise.ship, S.cruise.fare, S.cruise.ports.length]), [
    'Test Ship',
    0,
    2,
  ]);
  await done(page);
});

test('the big view never says a ship leaves when it is coming in', async () => {
  const page = await phone(CRUISE, { hash: '#/now', now: '2027-05-09T07:10:00+02:00' });
  await page.waitForSelector('#hu .hu-title');
  assert.match(await text(page, '#hu'), /There in.*Marseille.*Gets in at 9/);
  assert.doesNotMatch(await text(page, '#hu'), /Leaves/);
  await done(page);
});

test('the van is back before the depot shuts, and the evening before says when to leave', async () => {
  const page = await phone(VAN, {
    hash: '#/now',
    now: '2027-02-17T21:00:00+13:00',
    tz: 'Pacific/Auckland',
  });
  await page.waitForSelector('#hu .hu-title');
  assert.match(await text(page, '#hu'), /Tomorrow.*Drive to Christchurch.*leave by 7:30 am/);
  const [leave, last] = await read(page, () => [
    vnLeave(C.queenstown, C.christchurch, vnSpan().end),
    vnRoadHtml(C.queenstown, C.christchurch, vnSpan().end),
  ]);
  assert.equal(leave, 450);
  assert.match(last, /Give the van back/);
  assert.doesNotMatch(last, /At the campsite/);
  await done(page);
});
