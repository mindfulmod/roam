// Browser checks for "After the trip" (src/wrapup.js): once your own logged trip is over, its
// story opens with three stamps. Days asks one day at a time for a photo and a word (a star marks
// the best day, its photo is the cover), Story lets you change the drafted title and line, Share makes a postcard to send or
// save. Run `npm run build` first.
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

const LOG = {
  v: 1,
  stops: [
    {
      uid: 'a1',
      date: '2027-07-10',
      in: '09:00',
      out: '11:00',
      place: 'tokyo-sensoji',
      photos: [{ id: 'uaaaaaa1' }, { id: 'uaaaaaa2' }],
    },
    {
      uid: 'a2',
      date: '2027-07-12',
      in: '10:00',
      out: '12:00',
      place: 'kyoto-kiyomizu',
      photos: [{ id: 'uaaaaaa3' }],
    },
    {
      uid: 'a3',
      date: '2027-07-13',
      in: '15:00',
      out: '17:00',
      place: 'kyoto-fushimi',
      photos: [{ id: 'uaaaaaa4' }],
    },
  ],
};
// Four plain coloured photos, kept where the log keeps them.
async function seed(page) {
  await page.evaluate(async (log) => {
    localStorage.setItem('roam-trip-log', JSON.stringify(log));
    const colours = ['#c8501f', '#2a7', '#36c', '#d4a'];
    for (const [i, c] of colours.entries()) {
      const cv = document.createElement('canvas');
      cv.width = 80;
      cv.height = 60;
      const g = cv.getContext('2d');
      g.fillStyle = c;
      g.fillRect(0, 0, 80, 60);
      const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg'));
      await tlpPut(`uaaaaaa${i + 1}`, { blob });
    }
  }, LOG);
}
async function finished(clock = '2027-07-20T10:00:00') {
  const page = await openApp(browser, origin, { hash: '#/' });
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  await seed(page);
  await page.goto(origin + '/#/story/my-trip');
  await page.waitForSelector('.story-page');
  return page;
}

test('after the trip: a photo and a word a day, the drafted story, a postcard', async () => {
  const page = await finished();
  await page.waitForSelector('.wu-card');
  assert.equal(await page.locator('.wu-road li').count(), 3);
  // Day 1 (Tokyo): its two photos only.
  await page.waitForSelector('.wu-days[data-date="2027-07-10"]');
  assert.equal(await page.locator('.wu-ph').count(), 2);
  assert.match(await page.textContent('.story-hero'), /From .+ to .+/);
  await page.click('.wu-ph[data-id="uaaaaaa2"]');
  await page.click('[data-action="wu-feel"][data-id="Wow"]');
  // A photo and a word: on to day 2 by itself.
  await page.waitForSelector('.wu-days[data-date="2027-07-12"]');
  await page.click('[data-action="wu-best"]');
  await page.click('.wu-ph[data-id="uaaaaaa3"]');
  await page.click('[data-action="wu-feel"][data-id="Calm"]');
  await page.waitForSelector('.wu-days[data-date="2027-07-13"]');
  // Back a day keeps what was picked.
  await page.click('[data-action="wu-dgo"][data-id="-1"]');
  assert.equal(await page.getAttribute('.wu-ph[data-id="uaaaaaa3"]', 'aria-checked'), 'true');
  assert.equal(await page.getAttribute('[data-action="wu-best"]', 'aria-pressed'), 'true');
  await page.click('[data-action="wu-dgo"][data-id="1"]');
  await page.click('[data-action="wu-ok"][data-id="days"]');
  await page.waitForSelector('#wu-title');
  assert.equal(
    await page.evaluate(() => STORIES[storyNow.id].cover),
    'uaaaaaa3',
    'the best day’s photo is the cover',
  );
  assert.deepEqual(
    await page.evaluate(() => STORIES[storyNow.id].days[0].stops[0].photos.map((x) => x.id)),
    ['uaaaaaa2'],
    'one photo for the day',
  );
  assert.match(await page.textContent('.story-hero'), /Calm in Kyoto, wow in Tokyo/);
  assert.equal(await page.locator('.st-feel').count(), 2);
  assert.match(await page.textContent('#st-day-1 .st-feel'), /Calm/);
  // Story: change the title. It wraps on a phone but stays one line: Enter is done.
  await page.fill('#wu-title', 'Summer in Japan');
  await page.press('#wu-title', 'Enter');
  assert.equal(await page.inputValue('#wu-title'), 'Summer in Japan');
  await page.click('[data-action="wu-ok"][data-id="story"]');
  await page.waitForSelector('.wu-post img');
  assert.match(await page.textContent('.story-hero h1'), /Summer in Japan/);
  // Share: a postcard image is drawn; Save marks the last stamp and the card goes away.
  const size = await page.$eval('.wu-post img', (i) =>
    i.decode().then(() => [i.naturalWidth, i.naturalHeight]),
  );
  assert.deepEqual(size, [1080, 1350]);
  const download = page.waitForEvent('download');
  await page.click('[data-action="wu-save"]');
  assert.match((await download).suggestedFilename(), /^Summer-in-Japan\.png$/);
  await page.waitForFunction(() => !document.querySelector('.wu-card'));
  await page.reload();
  await page.waitForSelector('.story-page');
  assert.ok(!(await page.$('.wu-card')));
  assert.match(await page.textContent('.story-hero h1'), /Summer in Japan/);
  assert.deepEqual(page.errors, []);
});

test('a one-day trip: no day dots and no best-day star', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  await page.clock.install({ time: new Date('2027-07-20T10:00:00') });
  await page.reload();
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  await seed(page);
  await page.evaluate(() => {
    const log = JSON.parse(localStorage.getItem('roam-trip-log'));
    log.stops = log.stops.slice(0, 1);
    localStorage.setItem('roam-trip-log', JSON.stringify(log));
  });
  await page.goto(origin + '/#/story/my-trip');
  await page.waitForSelector('.wu-days');
  assert.ok(!(await page.$('.wu-pips, .wu-of, [data-action="wu-best"]')));
  assert.ok(await page.$('[data-action="wu-ok"][data-id="days"]'));
  assert.deepEqual(page.errors, []);
});

test('no card while the trip is still on, and Not now puts it away', async () => {
  const on = await finished('2027-07-13T20:00:00');
  assert.ok(!(await on.$('.wu-card')));
  await on.context().close();
  const page = await finished();
  await page.waitForSelector('.wu-card');
  await page.click('[data-action="wu-shut"]');
  assert.ok(!(await page.$('.wu-card')));
  await page.reload();
  await page.waitForSelector('.story-page');
  assert.ok(!(await page.$('.wu-card')));
  assert.deepEqual(page.errors, []);
});

test('back home: one quiet card on the home page, Not now waits', async () => {
  const page = await finished();
  await page.goto(origin + '/#/');
  await page.waitForSelector('.wu-nudge');
  assert.match(await page.textContent('.wu-nudge'), /Welcome home/);
  assert.equal(await page.getAttribute('.wu-nudge a', 'href'), '#/story/my-trip-2027-07-10');
  await page.click('[data-action="wu-later"]');
  assert.ok(!(await page.$('.wu-nudge')));
  await page.reload();
  await page.waitForSelector('.home');
  assert.ok(!(await page.$('.wu-nudge')), 'waits a few days');
  // Four days on it asks once more; a second Not now ends it.
  await page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('roam-wrapup'));
    all['my-trip-2027-07-10'].nudge.until = '2027-07-01';
    localStorage.setItem('roam-wrapup', JSON.stringify(all));
  });
  await page.reload();
  await page.waitForSelector('.wu-nudge');
  await page.click('[data-action="wu-later"]');
  await page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('roam-wrapup'));
    all['my-trip-2027-07-10'].nudge.until = '2027-07-01';
    localStorage.setItem('roam-wrapup', JSON.stringify(all));
  });
  await page.reload();
  await page.waitForSelector('.home');
  assert.ok(!(await page.$('.wu-nudge')), 'asked twice at most');
  assert.deepEqual(page.errors, []);
});

test('back home: no card on the day the trip ends or a month later', async () => {
  for (const clock of ['2027-07-13T20:00:00', '2027-08-20T10:00:00']) {
    const page = await finished(clock);
    await page.goto(origin + '/#/');
    await page.waitForSelector('.home');
    await page.waitForTimeout(300);
    assert.ok(!(await page.$('.wu-nudge')), clock);
    await page.context().close();
  }
});
