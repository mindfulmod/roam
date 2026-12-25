// Ready to go stays short: things to do are ticked and counted, advice waits in Good to know, the
// same clinic advice is said once, and the last week folds what was booked long ago. Papers,
// official warnings and medicines never leave the list. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, openReady, drawn } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function at(day, trip, more = {}) {
  const page = await openApp(browser, origin, {
    hash: '#/trip',
    tz: 'America/Toronto',
    state: {
      trip,
      days: Object.fromEntries(trip.map((id) => [id, 3])),
      startDate: '2027-07-10',
      checklist: ['pl-days'],
      budget: { origin: 'toronto', currency: 'CAD' },
      ...more,
    },
  });
  await page.clock.install({ time: new Date(`${day}T10:00:00-04:00`) });
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  await page.evaluate(() => loadCities(S.trip).then(() => route()));
  await drawn(page);
  await page.evaluate(() => (document.querySelector('.rd-ready').open = true));
  return page;
}
const heads = (page, sel) => page.$$eval(`${sel} h4`, (h) => h.map((x) => x.textContent));
const OUT = '#rd-rows > .rd-row',
  fold = (k) => `[data-keep="rd-${k}"] .rd-row`;
const close = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};
const ASIA = ['bangkok', 'hanoi', 'siem-reap'];

test('months ahead: three next steps, later by when, advice apart and uncounted', async () => {
  const p = await at('2027-02-20', ASIA);
  assert.equal(await p.locator(OUT).count(), 3);
  assert.ok((await p.locator('[data-keep="rd-later"] .rd-when').count()) >= 2);
  const tips = await heads(p, fold('tips'));
  assert.ok(tips.includes('Body clock'), tips.join());
  // No holiday and no closing day on these dates: no row to say so.
  assert.ok(!tips.some((x) => /[Hh]oliday|Closing/.test(x)), tips.join());
  assert.equal(await p.locator(`${fold('tips')} .rd-tick`).count(), 0);
  // The ring counts exactly what can be ticked.
  const all = Number((await p.textContent('.rd-ring small')).slice(1));
  assert.equal(await p.locator('.rd-ready .rd-tick').count(), all);
  await close(p);
});

test('the clinic says shared advice once and keeps what each country adds', async () => {
  const p = await at('2027-06-01', ASIA);
  const words = await p.textContent('[data-keep="rd-health"] .qg-more');
  assert.equal(words.match(/hepatitis A/g).length, 1);
  assert.equal(words.match(/dengue/g).length, 1);
  assert.match(words, /Thailand, Vietnam and Cambodia Routine vaccines/);
  // Every sentence of the guide is there; insurance has a row of its own.
  const lost = await p.evaluate(() => {
    const said = document.querySelector('[data-keep="rd-health"] .qg-more').textContent;
    return S.trip
      .flatMap((id) => C[id].countryGuide.health.split('. '))
      .map((x) => x.replace(/\.$/, '').replace(/ are advised$/, ''))
      .filter((x) => !said.includes(x) && !/^Bring travel insurance/.test(x));
  });
  assert.deepEqual(lost, []);
  await close(p);
});

test('the day before: papers and packing out, old bookings in one fold with one tap', async () => {
  const p = await at('2027-07-09', ASIA);
  const out = await heads(p, OUT);
  assert.ok(out.length <= 13, out.join());
  for (const t of ['Passport', 'Visa', 'Medicines', 'Pack']) assert.ok(out.includes(t), t);
  assert.ok(out.indexOf('Arrival forms') <= 2, 'forms go up with the passport');
  const early = await heads(p, fold('early'));
  assert.ok(early.includes('Flights') && early.includes('Places to sleep'), early.join());
  const was = Number(await p.textContent('.rd-ring b'));
  await openReady(p);
  await p.click('[data-action="rd-all"]');
  assert.equal(Number(await p.textContent('.rd-ring b')), was + early.length);
  await p.reload();
  await drawn(p);
  assert.equal(await p.locator('[data-keep="rd-early"]').count(), 0);
  assert.ok((await heads(p, fold('done'))).includes('Flights'), 'ticks kept');
  await close(p);
});

test('warnings and entry rules stay on the list; one city without a bed is not "done"', async () => {
  const p = await at('2027-07-09', ['mecca', 'nairobi', 'zanzibar'], {
    stays: { mecca: { label: 'Hotel', address: 'Street 1', lat: 21.4, lon: 39.8 } },
  });
  const out = await heads(p, OUT);
  for (const t of [
    'Read the advice for Saudi Arabia',
    'Visa',
    'Yellow fever card',
    'Medicines',
    'LGBTQ+ travellers',
    'Places to sleep',
  ])
    assert.ok(out.includes(t), `${t} in ${out.join()}`);
  await close(p);
});

test('what not to bring is one row', async () => {
  const p = await at('2027-07-05', ['muscat', 'singapore', 'sydney']);
  const row = p.locator('[data-keep="rd-nobring"]');
  assert.match(await row.locator('.rd-short').textContent(), /Vapes.*declare all food/);
  assert.match(await row.textContent(), /Vapes are banned in Oman and Singapore/);
  assert.equal(await p.locator('[data-keep="rd-smoke"], [data-keep="rd-bag"]').count(), 0);
  await close(p);
});
