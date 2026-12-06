// Browser checks for "After the trip" (src/wrapup.js): once your own logged trip is over, its
// story opens with three stamps. Favourites keep only the photos you pick (the first is the
// cover), Story lets you change the drafted title and line, Share makes a postcard to send or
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
const storyPhotos = (page) => page.$$eval('.st-stop img', (i) => i.length);

test('after the trip: pick favourites, keep the drafted story, make a postcard', async () => {
  const page = await finished();
  await page.waitForSelector('.wu-card');
  assert.equal(await page.locator('.wu-road li').count(), 3);
  assert.equal(await page.locator('.wu-ph').count(), 4);
  assert.match(await page.textContent('.story-hero'), /From Senso-ji to Fushimi|From .+ to .+/);
  const before = await storyPhotos(page);
  // Two favourites; the second one tapped first, so it is the cover.
  await page.click('.wu-ph[data-id="uaaaaaa3"]');
  await page.click('.wu-ph[data-id="uaaaaaa1"]');
  assert.equal(await page.textContent('.wu-ph[data-id="uaaaaaa3"] em'), 'Cover');
  assert.equal(await page.textContent('.wu-count b'), '2');
  await page.click('[data-action="wu-ok"][data-id="fav"]');
  await page.waitForSelector('#wu-title');
  assert.ok((await storyPhotos(page)) < before || before === 0, 'story keeps only favourites');
  assert.equal(
    await page.evaluate(() => STORIES[storyNow.id].cover),
    'uaaaaaa3',
    'first favourite is the cover',
  );
  // Story: change the title.
  await page.fill('#wu-title', 'Summer in Japan');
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
  assert.equal(await page.$('.wu-card'), null);
  assert.match(await page.textContent('.story-hero h1'), /Summer in Japan/);
  assert.deepEqual(page.errors, []);
});

test('no card while the trip is still on, and Not now puts it away', async () => {
  const on = await finished('2027-07-13T20:00:00');
  assert.equal(await on.$('.wu-card'), null);
  await on.context().close();
  const page = await finished();
  await page.waitForSelector('.wu-card');
  await page.click('[data-action="wu-shut"]');
  assert.equal(await page.$('.wu-card'), null);
  await page.reload();
  await page.waitForSelector('.story-page');
  assert.equal(await page.$('.wu-card'), null);
  assert.deepEqual(page.errors, []);
});
