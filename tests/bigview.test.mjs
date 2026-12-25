// The big view of Next up (src/bigview.js, #/now). Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { chromium, serveDist, openApp, setOffline, root, IPHONE } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const STAY = { lat: 35.6951, lon: 139.7016 },
  SUSHI = { lat: 35.6896, lon: 139.7006 }; // 620 m south of the stay
const STATE = {
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 3, kyoto: 2 },
  startDate: '2027-07-10',
  stays: { tokyo: { label: 'Hotel Gracery', address: '', ...STAY } },
};
const ticket = (over) => ({
  id: 'tabcdef1',
  title: 'Sushi counter',
  kind: 'food',
  day: '2027-07-11',
  at: '13:00',
  ref: 'QX-7781',
  place: '',
  spot: { label: 'Sushi', address: '', ...SUSHI },
  imgs: [],
  ...over,
});
const TRAIN = ticket({
  title: 'Nozomi 21',
  kind: 'train',
  day: '2027-07-13',
  at: '11:00',
  spot: null,
});
const MISSING = JSON.stringify({
  '2027-07-13': {
    items: {
      charger: { s: 0, t: 'Chargers', ico: 'plug', of: 'tabcdef1', for: 'Nozomi 21', at: 660 },
    },
    own: {},
  },
});
async function big(clock, { tickets = [ticket()], more = {}, at, sw, viewport } = {}) {
  const page = await openApp(browser, origin, {
    state: STATE,
    hash: '#/trip',
    tz: 'Asia/Tokyo',
    sw,
    ...(viewport ? { viewport } : {}),
  });
  await page.clock.install({ time: new Date(`${clock}+09:00`) });
  await page.evaluate(
    ([list, extra]) => {
      localStorage.setItem('tr-tickets', JSON.stringify(list));
      for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v);
    },
    [tickets, more],
  );
  if (at) {
    await page.context().grantPermissions(['geolocation']);
    await stand(page, at);
  }
  if (sw) await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  // The trip is on the phone: Today says so.
  if (sw) await page.waitForSelector('.rd-today .off-ok', { timeout: 30000 });
  await page.click('#nu .nu-big');
  await page.waitForSelector('#hu');
  return page;
}
const stand = (page, p, accuracy = 10) =>
  page.context().setGeolocation({ latitude: p.lat, longitude: p.lon, accuracy });
const says = (page, sel = '#hu') => page.$eval(sel, (e) => e.innerText.replace(/\s+/g, ' ').trim());
// The way the phone's top points. `side`: how far its screen is turned (a test browser may call an
// upright page 90, which no phone does).
const face = (page, heading, side = 0) =>
  page.evaluate(
    ([h, angle]) => {
      Object.defineProperty(screen, 'orientation', { value: { angle }, configurable: true });
      huHead = null;
      huTurn({ absolute: true, alpha: 360 - h, beta: angle ? 0 : 50, gamma: 0 });
      huPoint(true);
    },
    [heading, side],
  );
const until = (page, re) =>
  page.waitForFunction(
    (s) =>
      new RegExp(s).test((document.querySelector('#hu')?.innerText || '').replace(/\s+/g, ' ')),
    re,
  );

test('counts down to leaving, says when to go, and goes back to Today', async () => {
  const page = await big('2027-07-11T12:15:00');
  assert.match(await says(page), /Leave in 25 min Sushi counter By 12:40 pm · starts at 1 pm/);
  assert.ok(!(await page.isVisible('.topbar')), 'nothing else on the screen');
  await page.clock.setFixedTime(new Date('2027-07-11T12:42:00+09:00'));
  await page.evaluate(() => huRefresh());
  assert.match(await says(page, '.hu-main'), /Time to go Go now Sushi counter/);
  await page.clock.setFixedTime(new Date('2027-07-11T12:58:00+09:00'));
  await page.evaluate(() => huRefresh());
  assert.match(await says(page, '.hu-main'), /You’d be there about 1:\d\d pm/);
  await page.click('.hu-back');
  await page.waitForSelector('#nu');
  assert.ok(await page.isVisible('.topbar'));
  assert.equal(
    await page.evaluate(() => document.documentElement.className.includes('hu-')),
    false,
  );
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the same words as Next up, hour by hour, on every day of the trip', async () => {
  const page = await big('2027-07-10T08:00:00', { tickets: [ticket(), TRAIN] });
  for (let day = 10; day <= 15; day++)
    for (let h = 6; h <= 23; h += 1) {
      await page.clock.setFixedTime(
        new Date(`2027-07-${day}T${String(h).padStart(2, '0')}:10:00+09:00`),
      );
      const [title, next] = await page.evaluate(() => {
        huRefresh();
        return [document.querySelector('.hu-title').textContent, nuPick(rdDates())?.title];
      });
      assert.equal(title, next || 'Nothing next', `${day} July, ${h}:10`);
      const t = await says(page);
      assert.doesNotMatch(t, /undefined|null|NaN|false/, `${day} July, ${h}:10: ${t}`);
    }
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('which way: asked for by a tap, a straight line, an arrow only when standing still', async () => {
  const page = await big('2027-07-11T12:15:00', { at: STAY });
  assert.match(await says(page), /Show me which way Your location stays on this phone/);
  assert.equal(await page.evaluate(() => huWatch), null, 'off until asked');
  const asked = [];
  page.on('request', (r) => asked.push(r.url()));
  await page.click('[data-action="hu-way"]');
  await until(page, '620 m');
  assert.match(await says(page, '#hu-way'), /620 m South of you Straight line, not the route/);
  await face(page, 188);
  assert.match(await says(page, '#hu-way'), /Straight ahead/);
  assert.ok(await page.isVisible('.hu-point'));
  await face(page, 98, 90);
  assert.match(await says(page, '#hu-way'), /Straight ahead/, 'held sideways');
  await face(page, 98);
  assert.match(await says(page, '#hu-way'), /To your right/);
  // Moving: the arrow goes, and comes back once you stand.
  await stand(page, { lat: 35.6943, lon: 139.7016 });
  await until(page, 'Eyes up while you walk');
  assert.equal(await page.locator('.hu-point').count(), 0);
  await page.clock.runFor(6000);
  await until(page, 'To your right');
  // Roughly placed: about, and no arrow.
  await stand(page, { lat: 35.6943, lon: 139.7016 }, 400);
  await until(page, 'only knows roughly');
  assert.match(await says(page, '#hu-way'), /About \d+ m/);
  // Nothing about where you are is kept or sent.
  const kept = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  assert.doesNotMatch(kept, /35\.694/);
  assert.deepEqual(
    asked.filter((u) => /35\.69|139\.70/.test(u)),
    [],
  );
  assert.doesNotMatch(await page.getAttribute('.hu-acts a', 'href'), /origin/);
  await page.click('[data-action="hu-off"]');
  assert.equal(await page.evaluate(() => huWatch ?? huPos), null);
  assert.match(await says(page), /Show me which way/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('at the door the ticket comes up by itself; farther than planned, leave sooner', async () => {
  const page = await big('2027-07-11T12:15:00', { at: SUSHI });
  await page.click('[data-action="hu-way"]');
  await until(page, 'You’re here');
  assert.match(await says(page), /Starts at 1 pm, in 45 min QX-7781 Open ticket/);
  assert.equal(await page.locator('#hu-way *').count(), 0, 'no arrow at the door');
  await stand(page, { lat: 35.7148, lon: 139.7967 }); // Asakusa, across town
  await until(page, 'From where you are now');
  assert.match(await says(page, '.hu-main'), /Time to go|Leave in [1-9] min|Leave in 1\d min/);
  assert.match(await says(page, '#hu-way'), /9\.\d km West of you/);
  assert.equal(await page.locator('.hu-point').count(), 0, 'too far for an arrow');
  await page.click('.hu-back');
  await page.waitForSelector('#nu');
  assert.equal(await page.evaluate(() => huWatch), null, 'stops with the screen');
  await page.context().close();
});

test('location refused: it says so and the rest stays', async () => {
  const page = await big('2027-07-11T12:15:00');
  await page.evaluate(() => {
    navigator.geolocation.watchPosition = (ok, no) => (setTimeout(() => no({ code: 1 }), 0), 1);
  });
  await page.click('[data-action="hu-way"]');
  await until(page, 'Location is off');
  assert.match(await says(page), /Leave in 25 min/);
  assert.equal(await page.evaluate(() => localStorage.getItem('tr-bigview-loc')), null);
  await page.context().close();
});

test('a missing thing is on it, and so is what to bring; both can be settled from here', async () => {
  const page = await big('2027-07-13T10:05:00', { tickets: [TRAIN] });
  assert.match(await says(page), /Leave in 10 min Nozomi 21 .*Got these\? All your bags/);
  assert.equal(await page.locator('[data-action="hu-way"]').count(), 0, 'a train has no arrow');
  await page.click('[data-action="hu-have"]');
  assert.equal(await page.locator('.hu-bring').count(), 0);
  await page.click('.toast button');
  assert.equal(await page.locator('.hu-bring').count(), 1);
  await page.evaluate(() =>
    brMark('2027-07-13', 'charger', 0, {
      t: 'Chargers',
      ico: 'plug',
      of: 'tabcdef1',
      for: 'Nozomi 21',
      at: 660,
    }),
  );
  await page.click('.hu-miss');
  await page.click('.br-sheet [data-action="br-fix"][data-key="1"]');
  await page.waitForSelector('.hu-miss', { state: 'detached' });
  await page.click('[data-action="nu-done"]');
  assert.match(await says(page), /On the way to Kyoto/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('“Got these” is about what the screen asked, though the next thing is another by now', async () => {
  const page = await big('2027-07-13T10:05:00', { tickets: [TRAIN] });
  await page.waitForSelector('[data-action="hu-have"]');
  const done = await page.evaluate(() => {
    // Told on this phone a moment ago (another tab, or the minute has turned): nothing is next.
    nuPick = () => null;
    document.querySelector('[data-action="hu-have"]').click();
    return Object.values(brDay('2027-07-13').items).map((x) => [x.for, x.s === BR_HAVE]);
  });
  assert.ok(
    done.length && done.every(([name, have]) => name === 'Nozomi 21' && have),
    String(done),
  );
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('black on white by day, light on black after sunset, or as you choose', async () => {
  const page = await big('2027-07-11T12:15:00');
  const paint = () => page.$eval('#hu', (e) => getComputedStyle(e).backgroundColor);
  assert.equal(await paint(), 'rgb(255, 255, 255)');
  await page.click('.hu-light');
  assert.equal(await paint(), 'rgb(0, 0, 0)');
  await page.click('.hu-light');
  await page.clock.setFixedTime(new Date('2027-07-11T20:30:00+09:00'));
  await page.reload();
  await page.waitForSelector('#hu');
  assert.equal(await paint(), 'rgb(0, 0, 0)');
  await page.context().close();
});

test('fits small, tall and sideways phones; opens with no signal', async () => {
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    const page = await big('2027-07-13T10:05:00', { tickets: [TRAIN], viewport });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `${viewport.width} wide`,
    );
    const small = await page.$$eval('#hu a, #hu button', (l) =>
      l.map((x) => [x.innerText, x.getBoundingClientRect().height]).filter(([, h]) => h < 44),
    );
    assert.deepEqual(small, []);
    await page.context().close();
  }
  const page = await big('2027-07-11T12:15:00', { sw: true });
  await setOffline(page, true);
  await page.reload();
  await until(page, 'Leave in 2\\d min'); // keeping the trip takes a while
  if (!IPHONE)
    assert.match(await says(page), /No signal\. This screen and your tickets still work/);
  await page.context().close();
});

test('readable by everyone: contrast, names and roles, by day and by night', async () => {
  const axe = await readFile(path.join(root, 'node_modules/axe-core/axe.min.js'), 'utf8');
  for (const [clock, tickets, more] of [
    ['2027-07-11T12:35:00', [ticket()], {}],
    ['2027-07-11T20:35:00', [ticket({ at: '20:50' })], {}],
    ['2027-07-13T10:05:00', [TRAIN], { 'tr-bring': MISSING }],
  ]) {
    const page = await big(clock, { tickets, more, at: STAY });
    if (await page.locator('[data-action="hu-way"]').count())
      await page.click('[data-action="hu-way"]');
    await page.waitForTimeout(300);
    await page.evaluate(axe);
    const bad = await page.evaluate(async () =>
      (await window.axe.run('#hu')).violations.flatMap((v) =>
        v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 120)}`),
      ),
    );
    assert.deepEqual(bad, [], clock);
    await page.context().close();
  }
});

test('any day but a trip day, the link is the trip page', async () => {
  const page = await openApp(browser, origin, { state: STATE, hash: '#/now' });
  await page.waitForFunction(() => location.hash === '#/trip');
  await page.waitForSelector('.trippage');
  assert.ok(await page.isVisible('.topbar'));
  await page.context().close();
});
