// Next up on trips that move differently (a rail trip, Machu Picchu, a road trip) and on a day that
// goes wrong: late, a skipped stop, a missed train, no signal (src/nextup.js). Run `npm run build`
// first.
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

const stay = (label, lat, lon) => ({ label, address: '', lat, lon });
const ITALY = {
  tz: 'Europe/Rome',
  state: {
    trip: ['rome', 'florence', 'venice'],
    days: { rome: 3, florence: 2, venice: 2 },
    startDate: '2027-05-10',
    stays: {
      rome: stay('Hotel Roma', 41.9009, 12.5018),
      florence: stay('Hotel Firenze', 43.776, 11.25),
      venice: stay('Hotel Venezia', 45.441, 12.326),
    },
  },
};
const PERU = {
  tz: 'America/Lima',
  state: {
    trip: ['lima', 'cusco'],
    days: { lima: 2, cusco: 5 },
    startDate: '2027-06-10',
    stays: {
      lima: stay('Hotel Lima', -12.121, -77.03),
      cusco: stay('Hotel Cusco', -13.517, -71.978),
    },
  },
};
const PARKS = {
  tz: 'America/Denver',
  state: {
    trip: ['las-vegas', 'springdale', 'bryce', 'moab'],
    days: { 'las-vegas': 2, springdale: 3, bryce: 2, moab: 3 },
    startDate: '2027-09-10',
    stays: {
      'las-vegas': stay('Hotel LV', 36.115, -115.17),
      springdale: stay('Zion Lodge', 37.19, -112.998),
      moab: stay('Moab Inn', 38.573, -109.55),
    },
  },
};
let n = 0;
const ticket = (title, kind, day, at, over = {}) => ({
  id: `tabcdef${++n}`,
  title,
  kind,
  day,
  at,
  ref: '',
  place: '',
  imgs: [],
  ...over,
});
async function today(trip, clock, tickets = [], more = {}) {
  const page = await openApp(browser, origin, {
    state: trip.state,
    hash: '#/trip',
    tz: trip.tz,
    ...more,
  });
  await page.clock.install({ time: new Date(clock) });
  await page.evaluate((t) => localStorage.setItem('tr-tickets', JSON.stringify(t)), tickets);
  await page.reload();
  await page.waitForSelector('.rd-today .nu');
  return page;
}
const at = async (page, clock) => {
  await page.clock.setFixedTime(new Date(clock));
  await page.evaluate(() => route());
  return says(page);
};
const says = (page) =>
  page.evaluate(() => document.querySelector('#nu').innerText.replace(/\s+/g, ' '));

test('a road trip drives: no trains, no train time to ask for, Maps opens by car', async () => {
  const page = await today(PARKS, '2027-09-12T08:00:00-06:00');
  const nu = await says(page);
  assert.match(nu, /Drive to Springdale · Zion 2 h 45 min · leave by 11 am · clock 1 h ahead/);
  assert.match(nu, /A full tank/);
  assert.match(
    await page.locator('#nu a.nu-act').first().getAttribute('href'),
    /travelmode=driving/,
  );
  const card = await page.locator('.tv-today').innerText();
  assert.doesNotMatch(card, /train|station locker/i);
  // Setting off starts the road, with a time to be there.
  await page.click('#nu [data-action="nu-done"]');
  assert.match(await says(page), /On the way to Springdale · Zion There about 11:45 am/);
  // A park stop by its shuttle, the others by car, and dinner at dinner time.
  assert.match(await at(page, '2027-09-13T07:00:00-06:00'), /by park shuttle/);
  assert.match(await at(page, '2027-09-20T09:00:00-06:00'), /min by car/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Machu Picchu: sleep nearer, never a taxi, and the way back', async () => {
  const entry = ticket('Machu Picchu', 'sight', '2027-06-15', '08:00', {
    place: 'cusco-machu-picchu',
  });
  const fly = ticket('Flight to Cusco', 'flight', '2027-06-12', '10:30');
  const page = await today(PERU, '2027-06-12T06:00:00-05:00', [entry, fly]);
  // A flight in the middle of the trip says when to leave too, and the height is said on arrival.
  assert.match(await says(page), /Flight to Cusco 10:30 am · leave by \d/);
  const card = () => page.locator('.rd-now').innerText();
  assert.match(await card(), /Up to 3,400 m today/);
  assert.match(await card(), /Sleep in Aguas Calientes on 14 Jun/);
  assert.match(await at(page, '2027-06-14T21:00:00-05:00'), /too early from here/);
  assert.match(await at(page, '2027-06-15T06:00:00-05:00'), /go now, there about 10:45 am/);
  assert.match(await at(page, '2027-06-15T09:00:00-05:00'), /^Now Machu Picchu Since 8 am/);
  assert.match(
    await at(page, '2027-06-15T13:00:00-05:00'),
    /Back to Hotel Cusco .*road, train, then bus/,
  );
  // With a bed in Aguas Calientes the night before, it is a short bus up.
  const bed = ticket('Hostal', 'stay', '2027-06-14', '15:00', {
    spot: { label: 'Hostal', address: '', lat: -13.1547, lon: -72.5254 },
  });
  await page.evaluate((t) => localStorage.setItem('tr-tickets', JSON.stringify(t)), [entry, bed]);
  assert.match(await at(page, '2027-06-15T05:30:00-05:00'), /8 am · leave by 6:50 am/);
  await at(page, '2027-06-13T08:00:00-05:00');
  assert.doesNotMatch(await card(), /Sleep in Aguas/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a ticket moves its place to its day; the last morning leaves room for the flight', async () => {
  const page = await today(ITALY, '2027-05-11T07:00:00+02:00', [
    ticket('Colosseum', 'sight', '2027-05-11', '09:00', {
      place: 'rome-colosseum-and-roman-forum',
    }),
    ticket('Flight home', 'flight', '2027-05-18', '13:30'),
  ]);
  assert.match(await says(page), /Colosseum 9 am · leave by/);
  assert.match(await page.locator('.rd-stops').innerText(), /Colosseum/);
  assert.doesNotMatch(await at(page, '2027-05-11T21:00:00+02:00'), /Colosseum/);
  // Late for it: when you would get there.
  assert.match(await at(page, '2027-05-11T08:55:00+02:00'), /go now, there about 9:\d\d am/);
  assert.match(await at(page, '2027-05-18T06:00:00+02:00'), /Flight home 1:30 pm · leave by/);
  assert.match(await at(page, '2027-05-18T17:00:00+02:00'), /Safe travels home/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a missed train: say so, give the next time, and the day follows it', async () => {
  const page = await today(ITALY, '2027-05-13T10:20:00+02:00', [
    ticket('Frecciarossa 9518', 'train', '2027-05-13', '10:00'),
  ]);
  assert.match(await says(page), /On the way to Florence .*Missed it\?/);
  await page.click('#nu [data-action="nu-missed"]');
  assert.match(await page.locator('.nu-missed').innerText(), /Go to the desk/);
  await page.fill('.nu-next input', '11:30');
  await page.click('.nu-next button');
  assert.match(await says(page), /Frecciarossa 9518 11:30 am · leave by 10:45 am/);
  assert.match(await page.locator('.tv-today .tv-roadbox').innerText(), /11:30 am/);
  assert.match(await at(page, '2027-05-13T11:45:00+02:00'), /On the way to Florence There about/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a skipped stop: any stop left long behind asks, and Skip it moves on', async () => {
  const page = await today(ITALY, '2027-05-17T13:00:00+02:00');
  assert.match(await says(page), /^Been here yet\? Rialto Bridge/);
  await page.click('#nu [data-key="skip"]');
  const next = await says(page);
  assert.match(next, /^Next up/); // just moved on: nobody is asked about it yet
  assert.doesNotMatch(next, /Rialto/);
  assert.match(await at(page, '2027-05-17T18:00:00+02:00'), /^Been here yet\?/);
  await page.close();
});

test('no signal: Today still guides from the phone', async () => {
  const page = await today(
    ITALY,
    '2027-05-13T08:00:00+02:00',
    [ticket('Frecciarossa 9518', 'train', '2027-05-13', '10:00')],
    { sw: true },
  );
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.reload();
  await page.waitForSelector('.rd-today .nu');
  await page.waitForSelector('.rd-today .off-ok', { timeout: 30000 });
  await setOffline(page, true);
  await page.reload();
  await page.waitForSelector('.rd-today .nu');
  assert.match(await says(page), /Frecciarossa 9518 10 am · leave by 9:15 am/);
  await page.click('#nu [data-action="nu-done"]');
  assert.match(await says(page), /On the way to Florence/);
  await page.close();
});
