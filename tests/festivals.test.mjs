// Festivals on the trip's own dates: announced days, years that are not out yet, and a day whose
// far-off stops clash with a parade.
// Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, drawn } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function trip(state, now = '2027-01-10T10:00:00Z', hash = '#/trip') {
  const page = await openApp(browser, origin, { state, hash });
  await page.clock.install({ time: new Date(now) });
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  return page;
}
const cards = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.daycard')].map((c) => c.innerText.replace(/\s+/g, ' ')),
  );
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};

test('a moving festival shows on the days announced for its year, and never on a guess', async () => {
  const seville = (startDate) => ({ trip: ['seville'], days: { seville: 4 }, startDate });
  let page = await trip(seville('2027-04-11'));
  let list = await cards(page);
  assert.match(list[1], /12 Apr.*April Fair lights go on/);
  assert.match(list[2], /13 Apr.*April Fair/);
  assert.doesNotMatch(list[0], /April Fair/);
  await done(page);
  // Easter 2028 is known, so Holy Week has its days, said once in Ready to go.
  page = await trip(seville('2028-04-12'));
  assert.match((await cards(page))[0], /12 Apr.*Holy Week/);
  const easter = await page.evaluate(() => hdReadyRow().more);
  assert.equal(easter.match(/Holy Week/g).length, 1);
  await done(page);
  // 2028 is not out: no day says so, Ready to go does.
  page = await trip(seville('2028-04-24'));
  list = await cards(page);
  assert.doesNotMatch(list.join(), /April Fair/);
  const ready = await page.evaluate(() => {
    const r = hdReadyRow();
    return [r.title, r.short, r.more];
  });
  assert.equal(ready[0], 'Festivals and holidays');
  assert.match(ready[2], /April Fair.*2028 dates not out yet/s);
  // The city page says the same beside the festival.
  await page.evaluate(() => (location.hash = '#/city/seville?tab=arrival&card=events'));
  await page.waitForSelector('#city-events');
  assert.match(
    await page.locator('#city-events').innerText(),
    /A week in April, after Easter · 2028 dates not out yet/,
  );
  await done(page);
});

test('the same days every year, a holiday not said twice, a long festival said once', async () => {
  let page = await trip({ trip: ['bangkok'], days: { bangkok: 4 }, startDate: '2028-04-12' });
  const list = await cards(page);
  assert.match(list[1], /13 Apr.*Songkran water festival/);
  assert.doesNotMatch(list[1], /Songkran Festival/);
  await done(page);
  page = await trip({ trip: ['edinburgh'], days: { edinburgh: 4 }, startDate: '2027-08-09' });
  assert.deepEqual(
    (await cards(page)).map((t) => /Edinburgh Fringe/.test(t)),
    [true, false, false, false],
  );
  await done(page);
});

const KYOTO = {
  trip: ['kyoto'],
  days: { kyoto: 5 },
  startDate: '2027-07-15',
  agreed: {
    kyoto: {
      1: [['kyoto-nijo', '']],
      2: [['kyoto-kinkakuji', '']],
      3: [['FAR', '']],
      4: [['kyoto-fushimi', '']],
      5: [['kyoto-nishiki', '']],
    },
  },
};

test('a parade morning and a day out: says so, swaps in one tap, and takes it back', async () => {
  const look = await trip({ trip: ['kyoto'] });
  const { far, near } = await look.evaluate(() => ({
    far: C.kyoto.items.map((p) => P[p.id]).find((p) => hav(C.kyoto, p) > 25)?.id,
    near: C.kyoto.items
      .map((p) => P[p.id])
      .filter((p) => hav(C.kyoto, p) < 8 && !p.excursion && p.duration < 4 && !p.crowd?.shut)
      .slice(0, 4)
      .map((p) => p.id),
  }));
  await done(look);
  assert.ok(far && near.length === 4);
  const state = structuredClone(KYOTO),
    set = state.agreed.kyoto;
  set[3] = [[far, '']];
  [1, 2, 4, 5].forEach((n, i) => (set[n] = [[near[i], '']]));
  state.saved = [far, ...near];
  const page = await trip(state);
  const has = () => page.evaluate(() => S.agreed.kyoto);
  assert.match((await cards(page))[2], /17 Jul.*Clashes with this day’s stops/);
  assert.equal((await cards(page)).filter((t) => /Clashes/.test(t)).length, 1);
  await page.evaluate(() => (document.querySelectorAll('.daycard')[2].open = true));
  assert.match(
    (await page.locator('.hd-clash').innerText()).replace(/\s+/g, ' '),
    /You can’t do both .* is far out, and this starts at 9:00 am Swap with/,
  );
  await page.click('[data-action="hd-swap"]');
  const now = await has();
  assert.notEqual(now[3][0][0], far);
  assert.equal(Object.values(now).filter((d) => d[0]?.[0] === far).length, 1);
  assert.equal(await page.locator('.hd-clash, .hd-clash-peek').count(), 0);
  await page.click('.toast button');
  assert.deepEqual(await has(), set);
  await done(page);
});

test('Nyepi: nobody goes out, so the day asks to be left empty', async () => {
  const page = await trip({ trip: ['ubud'], days: { ubud: 5 }, startDate: '2027-03-05' });
  const list = await cards(page);
  assert.match(list[2], /7 Mar.*Demon parades/);
  assert.match(list[3], /8 Mar.*Nyepi, the day of silence.*Clashes/);
  await page.evaluate(() => (document.querySelectorAll('.daycard')[3].open = true));
  assert.match(await page.locator('.hd-clash').innerText(), /Nobody goes out this day/);
  assert.equal(await page.locator('.hd-clash button').count(), 0);
  await done(page);
});

test('smaller cities: a monthly party on its own nights only, and both days of a two-day procession', async () => {
  const phangan = (startDate) => ({ trip: ['koh-phangan'], days: { 'koh-phangan': 4 }, startDate });
  let page = await trip(phangan('2027-02-20'));
  let list = await cards(page);
  assert.deepEqual(
    list.map((t) => /(?<!the )Full Moon Party/.test(t)),
    [false, false, true, false],
  );
  // Nights weeks apart read as nights, not as one festival of eleven months.
  await page.evaluate(() => (location.hash = '#/city/koh-phangan?tab=arrival&card=events'));
  await page.waitForSelector('#city-events');
  assert.match(await page.locator('#city-events').innerText(), /next 22 Feb 2027/);
  await done(page);
  // Next year's nights are not out: said once in Ready to go, never on a day.
  page = await trip(phangan('2028-02-08'));
  list = await cards(page);
  assert.ok(!list.some((t) => /(?<!the )Full Moon Party/.test(t)));
  assert.match(
    await page.evaluate(() => hdReadyRow().more),
    /Full Moon Party.*2028 dates not out yet/s,
  );
  await done(page);
  page = await trip({ trip: ['lima'], days: { lima: 3 }, startDate: '2027-10-17' });
  assert.deepEqual(
    (await cards(page)).map((t) => /Lord of Miracles/.test(t)),
    [false, true, true],
  );
  await done(page);
});
