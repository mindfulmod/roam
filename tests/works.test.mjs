// Browser checks for closures with dates (src/app/13-works.js, data/works.json): the place sheet
// says what is shut and until when, the starting plan leaves out a place shut for the whole stay,
// a saved one is marked in the plan, and nothing shows once the works are over.
// Run `npm run build` first.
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

// The real dates move on, so the tests put their own on a real place.
const shut = (page, id, w) =>
  page.evaluate(
    ([pid, works]) => {
      P[pid].works = works;
    },
    [id, w],
  );
const WORKS = {
  from: '2027-05-06',
  to: '2028-03-31',
  until: 'spring 2028',
  what: 'Shut for repairs.',
  do: 'See the garden.',
  url: 'https://example.org/',
};
const TRIP = { trip: ['tokyo'], days: { tokyo: 3 }, startDate: '2027-07-11' };

test('works: words, dates and shut days', async () => {
  const page = await openApp(browser, origin, { state: TRIP, hash: '#/city/tokyo' });
  await shut(page, 'tokyo-museum', WORKS);
  const got = await page.evaluate(() => {
    const w = P['tokyo-museum'].works,
      { to, until, ...open } = w;
    return {
      before: wkWords(w, '2027-05-05'),
      now: wkWords(w, '2027-07-11'),
      noDate: wkWords(open, '2027-07-11'),
      part: wkWords({ ...w, part: true }, '2027-07-11'),
      good: wkWords({ from: '2028-01-01', good: true }, '2027-07-11'),
      goodSoon: wkWords({ from: '2028-01-01', until: 'end of 2027', good: true }, '2027-07-11'),
      shut: ['2027-05-05', '2027-05-06', '2028-03-31', '2028-04-01'].map((d) =>
        wkShutOn(P['tokyo-museum'], d),
      ),
      days: wkDays('tokyo'),
      stay: wkShutStay(P['tokyo-museum']),
      today: crShutOn(P['tokyo-museum'], '2027-07-13'),
    };
  });
  assert.deepEqual(got, {
    before: 'Closes 6 May 2027',
    now: 'Closed until spring 2028',
    noDate: 'Closed for now',
    part: 'Works until spring 2028',
    good: 'Closes for good 1 Jan 2028',
    goodSoon: 'Closes for good at the end of 2027',
    shut: [false, true, true, false],
    days: ['2027-07-11', '2027-07-13'],
    stay: true,
    today: true,
  });
  await page.close();
});

test('works: left out of the starting plan, marked when saved', async () => {
  const page = await openApp(browser, origin, { state: TRIP, hash: '#/city/tokyo' });
  const ids = () =>
    page.evaluate(() => cityAuto(C.tokyo, 3).bins.flatMap((d) => d.items.map((p) => p.id)));
  const usual = await ids();
  const id = usual[0];
  await shut(page, id, WORKS);
  assert.ok(!(await ids()).includes(id), `${id} is shut, so not offered`);
  await page.evaluate((pid) => {
    S.saved.push(pid);
    location.hash = '#/trip';
  }, id);
  await page.waitForSelector(`.day-stop [data-id="${id}"]`, { state: 'attached' });
  const pill = await page.$eval('.day-stop .wk-pill', (x) => x.textContent);
  assert.equal(pill, 'Closed until spring 2028');
  await page.close();
});

test('works: the place sheet says so, and stops when it is over', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/tokyo' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: new Date('2027-07-12T08:30:00') });
  await shut(page, 'tokyo-museum', WORKS);
  await page.evaluate(() => openPlace('tokyo-museum'));
  await page.waitForSelector('.modal .wk-place');
  assert.match(
    await page.textContent('.modal .wk-place'),
    /Closed until spring 2028.*Shut for repairs\..*See the garden\./s,
  );
  const box = await page.$eval('.modal .wk-place', (x) => x.scrollWidth - x.clientWidth);
  assert.equal(box, 0, 'nothing sticks out');
  await shut(page, 'tokyo-museum', { ...WORKS, to: '2027-07-11' });
  await page.evaluate(() => openPlace('tokyo-museum'));
  assert.equal(await page.$('.modal .wk-place'), null);
  assert.deepEqual(errors, []);
  await page.close();
});

test('works: in a later city, the travel days before it count', async () => {
  const page = await openApp(browser, origin, {
    state: { ...TRIP, trip: ['tokyo', 'kyoto'], days: { tokyo: 3, kyoto: 2 } },
    hash: '#/city/tokyo',
  });
  // Tokyo 11 to 13 July, the move on the 14th, Kyoto on the 15th and 16th.
  assert.deepEqual(await page.evaluate(() => wkDays('kyoto')), ['2027-07-15', '2027-07-16']);
  await page.close();
});
