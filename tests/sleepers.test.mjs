// Sleeper trains in Europe, India and Japan (data/moves.json nights): a train that goes three nights
// a week, or stops for track work, is only offered on a night it goes. The rest of a night ride is in
// solotrip.test.mjs.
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

async function trip(ids, startDate, nights = [], days = {}) {
  const state = {
    trip: ids,
    days: { ...Object.fromEntries(ids.map((id) => [id, 2])), ...days },
    startDate,
    nights,
    people: 1,
    checklist: ['pl-days'],
    budget: { origin: 'toronto', currency: 'CAD' },
  };
  const page = await openApp(browser, origin, { state, hash: '#/trip', tz: 'Europe/Paris' });
  await page.clock.install({ time: new Date('2026-12-28T09:00:00Z') });
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  return page;
}
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};
const pick = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('.tv-pick'),
      night = el?.querySelector('input[value="1"]');
    return el && { on: night.checked, off: night.disabled, say: el.innerText.replace(/\s+/g, ' ') };
  });
const night = (page) => page.evaluate(() => rdDayList().find((d) => d.night)?.night.id);

test('a train that goes some nights is offered on those', async () => {
  // Two days in Paris, then the move: Sunday 10 January, when the train to Berlin goes.
  let page = await trip(['paris', 'berlin'], '2027-01-08', ['paris>berlin']);
  let p = await pick(page);
  assert.ok(p.on && !p.off, JSON.stringify(p));
  assert.equal(await night(page), 'berlin');
  await done(page);

  // A day later it is Monday: by day again, and the choice says why.
  page = await trip(['paris', 'berlin'], '2027-01-09', ['paris>berlin']);
  p = await pick(page);
  assert.ok(!p.on && p.off, JSON.stringify(p));
  assert.match(p.say, /Not that night: Tue, Thu and Sun only/);
  assert.equal(await night(page), undefined);
  await done(page);

  page = await trip(['paris', 'berlin'], '');
  assert.match((await pick(page)).say, /Tue, Thu and Sun only/);
  await done(page);
});

test('track work stops a train, your own ticket knows better', async () => {
  const page = await trip(['rome', 'munich'], '2027-03-01', ['rome>munich']);
  const p = await pick(page);
  assert.ok(p.off, JSON.stringify(p));
  assert.match(p.say, /Not running until 30 August 2027/);
  assert.equal(await night(page), undefined);
  const day = await page.evaluate(() => {
    tkWrite([
      { id: 'tsleeper1', kind: 'train', title: 'Rome to Munich', day: '2027-03-03', at: '18:10' },
    ]);
    return [tkAt('train', '2027-03-03'), rdDayList().find((d) => d.night)?.night.id];
  });
  assert.deepEqual(day, ['18:10', 'munich']);
  await done(page);
});

test('where the only way is by night, the known train fills it in with no choice to make', async () => {
  const page = await trip(['bengaluru', 'hampi'], '2027-01-08');
  assert.equal(await pick(page), null);
  assert.equal(await night(page), 'hampi');
  const l = await page.evaluate(async () => {
    await loadCity('bengaluru');
    return tvLeg(C.bengaluru, C.hampi)?.dep;
  });
  assert.equal(l, '21:50');
  await done(page);
});
