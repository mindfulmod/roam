// Browser checks for Hajj and Umrah (src/journey.js). Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, go } from './helpers.mjs';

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
  trip: ['mecca', 'medina'],
  days: { mecca: 10, medina: 3 },
  startDate: '2027-05-10',
  budget: { origin: 'toronto' },
};
const HAJJ = { on: 'hajj', hajj: { year: '2027', at: '2027-05-10' } };
async function open(hash, clock, { journey, state = { budget: { origin: 'toronto' } } } = {}) {
  const page = await openApp(browser, origin, { state, hash });
  await page.clock.install({ time: new Date(clock) });
  await page.evaluate((j) => j && localStorage.setItem('tr-journey', JSON.stringify(j)), journey);
  await page.reload();
  await page.waitForSelector(hash.startsWith('#/journey') ? '.jn-page' : '#nu');
  return page;
}
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('tr-journey') || '{}'));
const trip = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('roam-atlas-v1')) || {});
const text = (page, sel) => page.$eval(sel, (e) => e.innerText.replace(/\s+/g, ' ').trim());

test('Hajj goes on the trip with its days, and Undo brings the old plan back', async () => {
  const page = await open('#/journey/hajj', '2026-12-23T10:00:00', {
    state: { trip: ['tokyo'], days: { tokyo: 3 }, startDate: '2027-07-10' },
  });
  assert.match(await text(page, '.jn-hero'), /14 May to 19 May 2027, 1448 AH/);
  assert.match(await text(page, '.jn-hero'), /Expected dates/);
  await page.click('[data-action="jn-plan"]');
  assert.match(await text(page, '#modal-heading'), /Tokyo/, 'says whose place it takes');
  await page.click('[data-action="jn-plan-yes"]');
  await page.waitForSelector('.jn-plan a[href="#/trip"]');
  let s = await trip(page);
  assert.deepEqual(s.trip, ['mecca', 'medina']);
  assert.equal(s.startDate, '2027-05-10');
  assert.equal(s.days.mecca, 10, 'to 19 May, the last day of stoning');
  await page.click('.toast button');
  await page.waitForSelector('.jn-plan button[data-action="jn-plan"]');
  s = await trip(page);
  assert.deepEqual(s.trip, ['tokyo']);
  assert.equal(s.startDate, '2027-07-10');
  assert.equal((await saved(page)).on, '');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('no school is picked for you; yours leads and the others stay', async () => {
  const page = await open('#/journey/hajj?step=muz', '2026-12-23T10:00:00');
  await page.waitForSelector('.jn-sheet .jn-diff');
  const all = await text(page, '.jn-sheet .jn-diff');
  for (const s of ['Hanafi', 'Maliki', 'Shafi‘i', 'Hanbali', 'Ja‘fari'])
    assert.ok(all.includes(s), s);
  assert.equal(await page.$('.jn-diff .mine'), null);
  await page.click('.modal-close, [data-action="close-modal"]');
  await page.click('[data-k="school"][data-v="maliki"]');
  await page.click('[data-action="jn-step"][data-id="muz"]');
  assert.match(await text(page, '.jn-sheet .jn-diff .mine'), /^Maliki/);
  assert.ok(await page.$('.jn-sheet .jn-diff .soft-fold'), 'the others are a tap away');
  await page.context().close();
});

test('Ja‘fari: tamattu’, and no umbrella asked of a man on the road to Arafat', async () => {
  const page = await open('#/journey/hajj', '2026-12-23T10:00:00', {
    journey: { school: 'jafari', who: 'man', hajj: { type: 'ifrad' } },
  });
  assert.equal(await page.$('[data-k="type"]'), null);
  await page.click('[data-action="jn-step"][data-id="to-arafat"]');
  assert.doesNotMatch(await text(page, '.jn-kit'), /umbrella/i);
  await page.context().close();
});

test('seven rounds: count, one back, and it is still there after a reload', async () => {
  const page = await open('#/journey/hajj?step=u-tawaf', '2027-05-10T20:00:00', {
    journey: HAJJ,
    state: TRIP,
  });
  for (let i = 0; i < 5; i++) await page.click('.jn-ring');
  await page.click('[data-action="jn-lap"][data-n="-1"]');
  assert.match(await text(page, '.jn-ring'), /^4/);
  await page.reload();
  await page.waitForSelector('.jn-ring');
  assert.match(await text(page, '.jn-ring'), /^4/);
  for (let i = 0; i < 3; i++) await page.click('.jn-ring');
  assert.match(await text(page, '#jn-count'), /Seven done/);
  assert.ok(await page.$eval('.jn-ring', (b) => b.disabled), 'an eighth tap does nothing');
  await page.click('.jn-sheet [data-action="jn-done"]');
  assert.equal((await saved(page)).hajj.done['u-tawaf'], true);
  await page.context().close();
});

test('Today on the day of Arafat: the rite leads, with its own things to bring', async () => {
  const page = await open('#/trip', '2027-05-15T13:00:00', { journey: HAJJ, state: TRIP });
  assert.match(
    await text(page, '#nu'),
    /Standing at Arafat Until sunset · then 6:5\d pm Muzdalifah/,
  );
  assert.match(await text(page, '.rd-today'), /Hajj: Arafat/);
  const rows = (await page.$$eval('.br-row', (r) => r.map((x) => x.textContent))).join(' ');
  assert.match(rows, /Nusuk card/);
  assert.match(rows, /Water/);
  assert.doesNotMatch(rows, /Passport/);
  await page.context().close();
});

test('the moon was seen a day later: every rite moves with it', async () => {
  const page = await open('#/journey/hajj', '2027-05-08T10:00:00', { journey: HAJJ, state: TRIP });
  await page.click('[data-k="moon"][data-v="1"]');
  assert.match(await text(page, '.jn-hero'), /15 May to 20 May 2027/);
  await go(page, '#/trip');
  const label = await page.evaluate(() => rdDayList().map((d) => d.day?.label || ''));
  assert.equal(label[6], 'Hajj: Arafat', '16 May, the seventh day');
  await page.context().close();
});

test('an Umrah in the weeks Mecca is closed says so, and not on a free date', async () => {
  const page = await open('#/journey/umrah', '2026-12-23T10:00:00', {
    journey: { umrah: { at: '2027-05-01' } },
  });
  assert.match(await text(page, '.jn-page'), /Mecca is closed to visitors then/);
  await page.click('.jn-set > summary');
  await page.fill('#jn-at', '2027-02-20');
  await page.waitForFunction(() => /Ramadan\./.test(document.querySelector('.jn-page').innerText));
  assert.doesNotMatch(await text(page, '.jn-page'), /closed to visitors/);
  assert.match(await text(page, '.jn-page'), /avoid non-essential travel/);
  await page.context().close();
});

test('on Hajj the trip never offers a tourist visa', async () => {
  const page = await open('#/trip', '2027-01-05T10:00:00', { journey: HAJJ, state: TRIP }).catch(
    () => null,
  );
  const p = page || (await openApp(browser, origin, { state: TRIP, hash: '#/trip' }));
  await p.evaluate((j) => localStorage.setItem('tr-journey', JSON.stringify(j)), HAJJ);
  const row = await p.evaluate(() => rdItems().find((x) => x.id === 'permit')?.short || '');
  assert.match(row, /Hajj visa/);
  await p.context().close();
});

test('ways in: Mecca’s page, and a search for the word', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/mecca' });
  await page.waitForSelector('.jn-doors a[href="#/journey/hajj"]');
  await go(page, '#/');
  await page.fill('#browse-search', 'umrah');
  await page.waitForSelector('#search-suggest .jn-doors a[href="#/journey/umrah"]');
  await go(page, '#/journey/nonsense');
  await page.waitForFunction(() => location.hash === '#/journey/hajj');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('odd saved words do no harm', async () => {
  const page = await open('#/journey/hajj', '2026-12-23T10:00:00', {
    journey: { on: 'x', school: '<b>', hajj: { at: 'soon', moon: 9, laps: { a: -3 }, done: [1] } },
  });
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

const WALK = { on: true, way: 'sarria5' };
const SANTIAGO = {
  trip: ['santiago-de-compostela'],
  days: { 'santiago-de-compostela': 7 },
  startDate: '2027-05-03',
};
async function camino(hash, clock, { walk, state } = {}) {
  const page = await openApp(browser, origin, { state: state || {}, hash });
  await page.clock.install({ time: new Date(clock) });
  await page.evaluate((j) => j && localStorage.setItem('tr-camino', JSON.stringify(j)), walk);
  await page.reload();
  await page.waitForSelector(hash.startsWith('#/journey') ? '.jn-page' : '#nu');
  return page;
}

test('the Camino: pick a way and a day, and it is the trip; Undo takes it off', async () => {
  const page = await camino('#/journey/camino', '2026-12-23T10:00:00');
  assert.match(await text(page, '.jn-page'), /2027 is a Holy Year/);
  await page.click('[data-action="cmn-way"][data-id="tui"]');
  await page.fill('#cmn-from', '2027-05-03');
  await page.click('[data-action="cmn-plan"]');
  await page.waitForSelector('.jn-plan a[href="#/trip"]');
  const s = await trip(page);
  assert.deepEqual(s.trip, ['santiago-de-compostela']);
  assert.equal(s.days['santiago-de-compostela'], 8, 'six days of walking and two in Santiago');
  assert.equal(s.startDate, '2027-05-03');
  await page.click('.toast button');
  await page.waitForSelector('[data-action="cmn-plan"]');
  assert.deepEqual((await trip(page)).trip, []);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the Camino on Today: the day’s walk leads, then tomorrow’s once it is done', async () => {
  const page = await camino('#/trip', '2027-05-05T07:00:00', { walk: WALK, state: SANTIAGO });
  assert.match(await text(page, '#nu'), /Palas de Rei to Arzúa 28 km · about 6½ h/);
  assert.match(await text(page, '.rd-today'), /Camino: Palas de Rei to Arzúa/);
  assert.match(await text(page, '.br'), /Credencial/);
  await page.click('[data-action="nu-done"]');
  await page.waitForFunction(() => /O Pedrouzo/.test(document.querySelector('#nu').innerText));
  assert.match(await text(page, '#nu'), /Tomorrow · 19 km/);
  assert.equal(await page.$('[data-action="nu-done"]'), null, 'tomorrow can’t be done today');
  const days = await page.evaluate(() =>
    rdDayList().map((d) => [d.day.rite || '', d.items.length]),
  );
  assert.equal(days.filter(([r]) => r).length, 5);
  const plan = await page.evaluate(() => buildDaysHtml(C['santiago-de-compostela']));
  assert.match(plan, /22 km · about 5 h/);
  assert.doesNotMatch(plan, /A free day|Dedicated excursion/, 'a day of walking isn’t empty');
  assert.ok(days[5][1] > 0 && days[6][1] > 0, 'the sights share the days after');
  await page.context().close();
});

test('two stamps a day are ticked, taken back and kept', async () => {
  const page = await camino('#/journey/camino?step=s-porto', '2027-05-03T12:00:00', {
    walk: WALK,
    state: SANTIAGO,
  });
  await page.click('.cmn-stamp[data-n="1"]');
  await page.click('.cmn-stamp[data-n="2"]');
  assert.match(await text(page, '#cmn-stamps'), /Both stamps in/);
  await page.reload();
  await page.waitForSelector('#cmn-stamps');
  assert.match(await text(page, '#cmn-stamps'), /Both stamps in/);
  await page.click('.cmn-stamp[data-n="2"]');
  assert.match(await text(page, '#cmn-stamps'), /1 of 2/);
  await page.context().close();
});

const JAPAN = {
  trip: ['tokyo', 'kyoto', 'osaka'],
  days: { tokyo: 4, kyoto: 3, osaka: 2 },
  startDate: '2027-07-10',
};
async function walk(id, step, clock, { mine, state } = {}) {
  const page = await openApp(browser, origin, { state: state || {}, hash: `#/journey/${id}` });
  await page.clock.install({ time: new Date(clock) });
  await page.evaluate(
    ([k, j]) => j && localStorage.setItem(k, JSON.stringify(j)),
    ['tr-' + id, mine],
  );
  if (step) await page.evaluate((s) => (location.hash += '?step=' + s), step);
  await page.reload();
  await page.waitForSelector('.jn-page');
  return page;
}

test('Kumano joins a Japan trip as a side trip, says summer is hot, and Undo takes it off', async () => {
  const page = await walk('kumano', '', '2026-12-23T10:00:00', { state: JAPAN });
  assert.match(await text(page, '.jn-note.bad'), /hot, humid and wet/);
  assert.equal(await page.$('#cmn-from'), null, 'the trip’s own dates count');
  assert.match(await text(page, '.jn-plan'), /After Osaka/);
  await page.click('[data-action="cmn-plan"]');
  await page.waitForSelector('.jn-plan a[href="#/trip"]');
  const s = await trip(page);
  assert.deepEqual(s.trip, ['tokyo', 'kyoto', 'osaka', 'kumano']);
  assert.equal(s.days.kumano, 2);
  assert.equal(s.startDate, '2027-07-10');
  assert.match(await text(page, '.cityhero'), /Hosshinmon-oji to Hongu/);
  await page.click('.toast button');
  await page.waitForSelector('[data-action="cmn-plan"]');
  assert.deepEqual((await trip(page)).trip, JAPAN.trip);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('Kumano on the trip: the walk leads the day, and its sights share the next', async () => {
  const page = await walk('kumano', '', '2027-10-05T07:00:00', {
    mine: { on: true, way: 'short' },
    state: { trip: ['kumano'], days: { kumano: 2 }, startDate: '2027-10-05' },
  });
  assert.match(await text(page, '#nu'), /Hosshinmon-oji to Hongu 7.5 km · 2 to 3 h/);
  const days = await page.evaluate(() =>
    rdDayList().map((d) => [d.day.rite || '', d.items.map((p) => p.id)]),
  );
  assert.match(days[0][0], /Kumano Kodo/);
  assert.ok(days[1][1].length > 0);
  assert.ok(!days[1][1].includes('kumano-hosshinmon'), 'the walk isn’t planned twice');
  await page.context().close();
});

test('Shikoku: a stamp for each temple, and how to pray one tap away', async () => {
  const page = await walk('shikoku', 't1-t5', '2027-04-05T09:00:00', {
    mine: { on: true, way: 'five' },
    state: { trip: ['tokushima'], days: { tokushima: 2 }, startDate: '2027-04-05' },
  });
  await page.waitForSelector('#cmn-stamps');
  assert.equal((await page.$$('.cmn-stamp')).length, 5);
  await page.click('.cmn-stamp[data-n="2"]');
  assert.match(await text(page, '#cmn-stamps'), /2 of 5 stamps Next: Temple 3 Konsen-ji/);
  await page.click('.jn-sheet .soft-fold > summary');
  assert.match(await text(page, '.jn-sheet'), /Bow once at the gate/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the walks are offered from the cities near them and in the search', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  await page.waitForSelector('.jn-doors a[href="#/journey/kumano"]');
  const found = (q) => page.evaluate((x) => jnSearchHtml(x), q);
  assert.match(await found('kumano kodo'), /journey\/kumano/);
  assert.match(await found('88 temples'), /journey\/shikoku/);
  assert.equal((await found('pilgrimage')).match(/href/g).length, 6);
  await page.context().close();
});

test('the Buddhist circuit: India first, and the border said plainly for the other order', async () => {
  const page = await walk('buddha', '', '2026-12-23T10:00:00');
  assert.equal(await page.$('.jn-note.bad'), null);
  await page.click('[data-action="crc-way"][data-id="life"]');
  assert.match(await text(page, '.jn-note.bad'), /e-Visa doesn’t work at the Sunauli border/);
  await page.click('[data-action="crc-way"][data-id="four"]');
  await page.fill('#crc-from', '2027-11-01');
  await page.click('[data-action="crc-plan"]');
  await page.waitForSelector('.jn-plan a[href="#/trip"]');
  const s = await trip(page);
  assert.deepEqual(s.trip, ['bodh-gaya', 'varanasi', 'kushinagar', 'lumbini']);
  assert.equal(s.startDate, '2027-11-01');
  const before = await text(page, '.jn-before');
  assert.match(before, /Nepal: visa on arrival/);
  await page.click('.toast button');
  await page.waitForSelector('[data-action="crc-plan"]');
  assert.deepEqual((await trip(page)).trip, []);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the Buddhist circuit joins a trip to India, and its places lead their first days', async () => {
  const page = await walk('buddha', '', '2027-11-04T07:00:00', {
    mine: { way: 'india' },
    state: { trip: ['delhi', 'tokyo'], days: { delhi: 2, tokyo: 2 }, startDate: '2027-11-01' },
  });
  await page.click('[data-action="crc-plan"]');
  await page.waitForSelector('.jn-plan a[href="#/trip"]');
  assert.deepEqual((await trip(page)).trip, [
    'delhi',
    'bodh-gaya',
    'varanasi',
    'kushinagar',
    'tokyo',
  ]);
  assert.match(await text(page, '#nu'), /Bodh Gaya: the awakening/);
  const firsts = await page.evaluate(() =>
    rdDayList()
      .filter((d) => d.day?.rite)
      .map((d) => d.items[0].id),
  );
  assert.deepEqual(firsts, [
    'bodh-gaya-bodh-gaya-mahabodhi',
    'varanasi-varanasi-sarnath',
    'kushinagar-mahaparinirvana',
  ]);
  const twice = await page.evaluate(() => {
    const all = rdDayList().flatMap((d) => (d.items || []).map((p) => p.id));
    return all.length - new Set(all).size;
  });
  assert.equal(twice, 0, 'no place is planned twice');
  await page.click('[data-action="nu-done"]');
  await page.waitForFunction(() => !/the awakening/.test(document.querySelector('#nu')?.innerText));
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('advice not to go comes before anything to book: planner, city page, Ready to go', async () => {
  const page = await openApp(browser, origin, { hash: '#/journey/hajj' });
  for (const hash of ['#/journey/hajj', '#/journey/umrah']) {
    await go(page, hash);
    const strip = await page.innerText('.jn-page .ad-strip[open]');
    assert.match(strip, /avoid non-essential travel to Saudi Arabia/);
    assert.match(strip, /Riyadh and Dammam airports/);
    assert.match(strip, /Insurance: many policies don’t pay/);
    assert.match(strip, /updated 6 December 2026/);
    const above = await page.evaluate(
      () =>
        document.querySelector('.ad-strip').getBoundingClientRect().top <
        document.querySelector('.jn-before').getBoundingClientRect().top,
    );
    assert.ok(above, 'read before the booking steps');
  }
  for (const id of ['mecca', 'medina', 'riyadh', 'jeddah', 'alula']) {
    await go(page, `#/city/${id}`);
    assert.match(await page.innerText('.citypage > .ad-strip'), /Canada’s advice/);
  }
  // Where the advice is ordinary care, there is no strip.
  await go(page, '#/city/kyoto');
  assert.equal(await page.locator('.ad-strip').count(), 0);
  // On a trip it leads Ready to go and stays marked until it is ticked as read.
  const rows = await page.evaluate(() => {
    S.trip = ['mecca'];
    S.startDate = '2027-02-01';
    const [first] = rdItems(),
      before = first.warn;
    S.checklist.push('rd-' + first.id);
    return [first.title, before, rdItems()[0].warn];
  });
  assert.deepEqual(rows, ['Read the advice for Saudi Arabia', true, false]);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
