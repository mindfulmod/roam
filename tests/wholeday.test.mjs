// A trip day from waking up to bed (src/nextup.js): the line at the top of Today always has the
// next thing to do, when to leave for it, or asks for the one fact it lacks. Run `npm run build` first.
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

const STATE = {
  trip: ['tokyo', 'kyoto', 'osaka'],
  days: { tokyo: 4, kyoto: 3, osaka: 3 },
  startDate: '2027-07-10',
  stays: {
    tokyo: { label: 'Hotel Gracery', address: '', lat: 35.6951, lon: 139.7016 },
    kyoto: { label: 'Hotel Kanra', address: '', lat: 34.9918, lon: 135.7588 },
    osaka: { label: 'Cross Hotel', address: '', lat: 34.6697, lon: 135.501 },
  },
};
const ticket = (over) => ({
  id: 'tabcdef1',
  title: 'Sushi counter',
  kind: 'food',
  day: '2027-07-12',
  at: '19:30',
  ref: '',
  place: '',
  imgs: [],
  ...over,
});
async function today(clock, tickets = []) {
  const page = await openApp(browser, origin, { state: STATE, hash: '#/trip' });
  await page.clock.install({ time: new Date(clock) });
  await page.evaluate((t) => localStorage.setItem('tr-tickets', JSON.stringify(t)), tickets);
  await page.reload();
  await page.waitForSelector('.rd-today .nu');
  return page;
}
const line = (page) => page.$eval('#nu', (e) => e.innerText.replace(/\s+/g, ' ').trim());
async function at(page, clock) {
  await page.clock.setFixedTime(new Date(clock));
  await page.evaluate(() => nuRefresh());
  return line(page);
}

test('morning: when to set off for the first stop; hours later it asks if you have been', async () => {
  const page = await today('2027-07-15T06:30:00');
  assert.match(
    await line(page),
    /Next up Kiyomizu-dera.* About 7:45 am · leave by 7:\d\d am/,
    'before the crowds',
  );
  assert.equal(await page.locator('.rd-now .et-today').count(), 0, 'Bring already asks for these');
  assert.match(await at(page, '2027-07-15T07:25:00'), /About 7:45 am · time to go/);
  const noon = await at(page, '2027-07-15T10:00:00');
  assert.match(noon, /min (by|walk)/, 'no time that has gone');
  assert.doesNotMatch(noon, /7:45/);
  assert.match(await at(page, '2027-07-15T14:00:00'), /^Been here yet\?/);
  assert.match(await at(page, '2027-07-15T17:00:00'), /Bring/);
  assert.doesNotMatch(await line(page), /sunscreen/, 'no hat for the evening');
  await page.click('[data-action="nu-done"]');
  assert.match(await line(page), /^Next up/, 'ticked once, it stops asking');
  // An evening walk is not a morning's first stop.
  await page.clock.setFixedTime(new Date('2027-07-20T07:00:00'));
  await page.evaluate(() => route());
  await page.waitForSelector('#nu');
  assert.doesNotMatch(await line(page), /evening walk/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('travel day: asks for the train, then leave-by, on the way, and the stay', async () => {
  const page = await today('2027-07-14T07:30:00');
  assert.match(await line(page), /to Kyoto What time\?.*Add time Skip/);
  await page.click('.nu-act[data-action="nu-set"]');
  // Our own clock opens at once, for that very box (src/pick.js).
  await page.waitForSelector('.pik-time');
  assert.equal(
    await page.getAttribute('.pik-time', 'aria-label'),
    await page.getAttribute('[data-tv-time]', 'aria-label'),
  );
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.pik'));
  // Its ticket is enough: the travel day's own clock takes it too.
  await page.evaluate(
    (t) => {
      localStorage.setItem('tr-tickets', JSON.stringify([t]));
      route();
    },
    ticket({ title: 'Nozomi 21', kind: 'train', day: '2027-07-14', at: '11:00' }),
  );
  await page.waitForSelector('.tv-today');
  assert.match(await line(page), /Nozomi 21 11 am · leave by 10:15 am/);
  assert.equal(await page.inputValue('[data-tv-time]'), '11:00');
  assert.match(
    await at(page, '2027-07-14T12:00:00'),
    /On the way to Kyoto There about 1:20 pm · then drop your bags/,
  );
  assert.match(await at(page, '2027-07-14T13:30:00'), /Hotel Kanra Drop your bags/);
  await page.close();
});

test('last day: no flight time is asked for first; Skip gives the day back', async () => {
  const page = await today('2027-07-21T08:00:00');
  assert.match(await line(page), /Your flight home What time\?/);
  await page.click('[data-action="nu-done"]');
  assert.doesNotMatch(await line(page), /flight home/);
  await page.evaluate(
    (t) => {
      localStorage.setItem('tr-tickets', JSON.stringify([t]));
      route();
    },
    ticket({ title: 'AC 2', kind: 'flight', day: '2027-07-21', at: '18:00' }),
  );
  await page.waitForSelector('#lv-fly');
  assert.equal(await page.inputValue('#lv-fly'), '18:00', 'the ticket fills it in');
  assert.match(await at(page, '2027-07-21T15:30:00'), /AC 2 6 pm · (leave by|time to go)/);
  await page.close();
});

test('dinner with no address: found once, then a leave-by; after it, back to the stay', async () => {
  const page = await today('2027-07-12T17:00:00', [ticket()]);
  assert.match(await line(page), /Sushi counter 7:30 pm Big view Where\?/);
  let asked = '';
  await page.route('https://photon.komoot.io/**', (r) => {
    asked = r.request().url();
    return r.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: {
        features: [
          {
            geometry: { type: 'Point', coordinates: [139.77, 35.665] },
            properties: { name: 'Sushi <b>One</b>', street: 'Tsukiji', city: 'Tokyo' },
          },
        ],
      },
    });
  });
  await page.click('#nu [data-key="where"]');
  // The form is in the last script: a tap this early opens it as soon as that is here.
  await page.waitForFunction(() => document.activeElement.id === 'tk-where');
  await page.fill('#tk-where', 'sushi one');
  await page.press('#tk-where', 'Enter');
  await page.click('[data-action="tk-spot"]');
  assert.match(decodeURIComponent(asked), /sushi\+one,\+Tokyo/);
  assert.equal(await page.inputValue('#tk-where'), 'Sushi <b>One</b>');
  await page.click('.tk-form [type="submit"]');
  await page.evaluate(() => closeModal());
  assert.match(await line(page), /Sushi counter 7:30 pm · leave by 6:\d\d pm Big view Go/);
  // Nearly time: every other screen says so.
  await page.clock.setFixedTime(new Date('2027-07-12T18:40:00'));
  assert.equal(await page.locator('#br-flag').count(), 0, 'Today says it itself');
  await go(page, '#/saved');
  assert.match(await page.innerText('#br-flag'), /(Leave by 6:\d\d pm|Time to go)\s+Sushi counter/);
  await page.click('#br-flag');
  await page.waitForSelector('#nu');
  assert.equal(await page.locator('#br-flag').count(), 0);
  assert.match(
    await at(page, '2027-07-12T21:00:00'),
    /Back to Hotel Gracery Last ride about 12:30 am Big view Go Done/,
  );
  await page.click('[data-action="nu-done"]');
  assert.match(await line(page), /Tomorrow about .*leave by .*up by/, 'then tomorrow');
  assert.deepEqual(page.errors, []);
  await page.close();
});
