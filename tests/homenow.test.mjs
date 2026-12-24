// Browser checks for home on a return visit (src/homenow.js): the hero and one ticket follow the
// trip (planning, on the trip, no dates yet), and "Since …" shows only what really changed.
// Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp } from './helpers.mjs';
import { fakeBackend } from './fake-backend.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const TRIP = {
  trip: ['tokyo', 'kyoto', 'osaka'],
  days: { tokyo: 3, kyoto: 2, osaka: 2 },
  startDate: '2027-07-10',
  saved: ['tokyo-sensoji', 'kyoto-fushimi'],
};
async function at(state, time, before) {
  const page = await openApp(browser, origin, { state });
  await page.clock.install({ time: new Date(time) });
  // openApp's own first load, at the real date, counts as a visit: forget it.
  await page.evaluate(() => localStorage.removeItem('tr-home-visit'));
  if (before) await page.evaluate(before);
  await page.reload();
  await page.waitForSelector('#app .home .home-hero h1');
  return page;
}
const hero = (page) => page.innerText('#app .home-hero h1');

test('home: planning counts down in the hero and on one ticket, in place of the two doors', async () => {
  const page = await at(TRIP, '2027-06-01T10:00:00');
  assert.equal(await hero(page), 'Tokyo in 39 days');
  assert.equal(await page.locator('.hn-ticket').count(), 1);
  assert.match(await page.innerText('.hn-stub'), /10\s*Jul/);
  assert.doesNotMatch(await page.innerText('.hn-ticket'), /39/, 'the countdown is said twice');
  assert.equal(await page.locator('.hn-ticket').getAttribute('href'), '#/trip');
  assert.equal(await page.locator('.hq-choose').count(), 0, 'cards stacked, not replaced');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('home: on the trip the hero names the day and city; a dateless plan asks for dates', async () => {
  const page = await at(TRIP, '2027-07-14T10:00:00');
  assert.equal(await hero(page), 'Day 5 in Kyoto');
  assert.match(await page.innerText('.hn-ticket'), /Next up/);
  assert.match(await page.innerText('.hn-stub'), /5\s*of 9/);
  await page.context().close();

  const plain = await at({ trip: ['lisbon', 'porto'], days: { lisbon: 3 } }, '2027-06-01T10:00');
  assert.equal(await hero(plain), 'Where to next?');
  assert.match(await plain.innerText('.hn-ticket'), /Pick dates/);
  assert.deepEqual(plain.errors, []);
  await plain.context().close();
});

test('home: dreaming keeps the doors, the picture changes by day, and news shows only when real', async () => {
  const S = { saved: ['kyoto-fushimi', 'lisbon-pasteis-de-belem', 'rome-pantheon'] };
  const page = await at(S, '2027-03-02T10:00:00');
  assert.equal(await hero(page), 'Where to next?');
  assert.equal(await page.locator('.hq-choose').count(), 1);
  // A first look on this phone has nothing to compare with: no strip.
  assert.equal(await page.locator('.hn-news').count(), 0);
  const pic1 = await page.getAttribute('.home-hero img', 'src');
  const row1 = await page.getAttribute('.feelrow .feeltile', 'href');
  await page.context().close();

  // Back days later, in a new month: Kyoto's best months have come, and new ideas.
  const back = await at(S, '2027-03-03T10:00:00', () =>
    localStorage.setItem(
      'tr-home-visit',
      JSON.stringify({ at: '2027-02-26T09:00:00.000Z', lastMonth: 2, seen: [] }),
    ),
  );
  assert.match(await back.innerText('.hn-since'), /^Since (Friday|Thursday)$/);
  const chips = await back.locator('.hn-chip').allInnerTexts();
  assert.ok(chips.includes('Kyoto at its best'), chips.join(' / '));
  assert.ok(chips.includes('Ideas for April'), chips.join(' / '));
  assert.ok(chips.length <= 3);
  assert.notEqual(
    await back.getAttribute('.home-hero img', 'src'),
    pic1,
    'same picture as yesterday',
  );
  assert.notEqual(
    await back.getAttribute('.feelrow .feeltile', 'href'),
    row1,
    'ideas row did not turn',
  );
  // Coming home again in the same visit keeps the strip; the next visit has nothing new.
  await back.evaluate(() => (location.hash = '#/saved'));
  await back.evaluate(() => (location.hash = '#/'));
  await back.waitForSelector('.hn-news');
  await back.clock.fastForward('02:00:00');
  await back.reload();
  await back.waitForSelector('#app .home-hero h1');
  assert.equal(await back.locator('.hn-news').count(), 0, 'old news shown again');
  assert.deepEqual(back.errors, []);
  await back.context().close();
});

test('home: the trip bar steps aside where the ticket already opens the trip', async () => {
  const page = await at(TRIP, '2027-06-01T10:00:00');
  assert.equal(await page.locator('.hn-ticket').count(), 1);
  assert.equal(await page.locator('#minicart').isHidden(), true, 'two ways into the same trip');
  await page.evaluate(() => (location.hash = '#/city/kyoto'));
  await page.waitForSelector('#app .city-hero, #app .cityhead, #app h1');
  await page.waitForTimeout(300);
  assert.equal(
    await page.locator('#minicart').isHidden(),
    false,
    'the bar is gone from city pages',
  );
  await page.context().close();
  // Dreaming with saves: no ticket, so the bar still offers to start a trip.
  const dream = await at({ saved: ['kyoto-fushimi'] }, '2027-06-01T10:00:00');
  assert.equal(await dream.locator('#minicart').isHidden(), false);
  await dream.context().close();
});

test('home: on the smallest phone the search hint and both doors show whole words', async () => {
  const page = await openApp(browser, origin, {
    state: { saved: ['kyoto-fushimi'] },
    viewport: { width: 320, height: 568 },
  });
  await page.waitForSelector('#app .home .hq-choose');
  const cut = await page.evaluate(() =>
    [...document.querySelectorAll('.home-quick .hq strong')]
      .filter((e) => e.scrollWidth > e.clientWidth + 1)
      .map((e) => e.textContent),
  );
  assert.deepEqual(cut, []);
  // The hint, typed into the box, needs no scrolling (late styles change the box: wait for them).
  await page.waitForFunction(() => typeof hnHome === 'function' && moreDone);
  await page.waitForTimeout(300);
  const room = await page.evaluate(() => {
    const i = document.querySelector('#browse-search');
    i.value = i.placeholder;
    const r = i.clientWidth - i.scrollWidth;
    i.value = '';
    return r;
  });
  assert.ok(room >= 0, `search hint cut by ${-room}px`);
  await page.context().close();
});

test('home: friends’ plan news shows their faces in their own colours', async () => {
  const fake = fakeBackend({ at: () => Date.parse('2027-02-01T10:00:00') });
  const alex = fake.member('Alex'),
    sam = fake.member('Sam'),
    noor = fake.member('Noor');
  fake.befriend(alex, sam);
  fake.befriend(alex, noor);
  const trip = fake.trip('Japan', '2027-07-10', '2027-07-20', [alex, sam, noor]);
  [sam, noor].forEach((who, i) =>
    fake.items.set(`9b2c5a1e-0000-4000-8000-00000000000${i}`, {
      id: `9b2c5a1e-0000-4000-8000-00000000000${i}`,
      trip_id: trip,
      kind: 'note',
      title: 'Note ' + i,
      added_by: who,
      body: null,
      done: false,
      per_person: true,
      everyone: false,
      secret: false,
      created_at: '2027-02-01T09:00:00.000Z',
    }),
  );
  const page = await openApp(browser, origin, {
    backend: fake,
    session: { ...fake.sessionFor(alex), expires_at: Math.floor(Date.parse('2031-01-01') / 1000) },
    state: { ...TRIP, with: trip },
  });
  await page.clock.install({ time: new Date('2027-02-01T10:00:00') });
  await page.evaluate((t) => {
    localStorage.setItem(
      'tr-home-visit',
      JSON.stringify({ at: '2027-01-29T09:00:00.000Z', lastMonth: 1, seen: [] }),
    );
    localStorage.setItem('tr-plan-seen', JSON.stringify({ [t]: '2027-01-29T09:00:00.000Z' }));
  }, trip);
  await page.reload();
  await page.waitForSelector('.hn-chip .hn-faces .st-avatar');
  assert.match(await page.innerText('.hn-chip[href^="#/plan/"]'), /2 new in the plan/);
  const faces = await page.evaluate(() =>
    [...document.querySelectorAll('.hn-faces .st-avatar')].map((e) => {
      const r = e.getBoundingClientRect();
      return { bg: getComputedStyle(e).backgroundColor, w: Math.round(r.width) };
    }),
  );
  assert.equal(faces.length, 2);
  for (const f of faces) {
    assert.notEqual(f.bg, 'rgba(0, 0, 0, 0)', 'a face with no colour: white letter on white');
    assert.equal(f.w, 36, 'faces squeezed by the text rule');
  }
  assert.notEqual(faces[0].bg, faces[1].bg, 'two friends, one colour');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
