// Browser checks for sharing a trip's story with friends who did not travel (src/viewers.js),
// with three phones against the stand-in for the accounts project (tests/fake-backend.mjs): a
// traveller suggests a friend and opens the trip; the other traveller says yes in Needs you; the
// friend finds the story in the Feed, without the photo someone hid, and loves, comments and
// wants to go; the travellers see it, faces and the ripple included, and remove a comment; one
// traveller closing the trip takes it out of the friend's Feed at once. Run `npm run build`
// first; `npm test` does both.
import test, { before, after } from 'node:test';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium, serveDist, openApp, root, PHONE } from './helpers.mjs';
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

const NOW = '2027-07-20T10:00:00';
const LATER = Math.floor(Date.parse('2031-01-01') / 1000);
const HOSTILE = `"><img src=x onerror="window.__ran=1"><b data-injected>x</b>`;
const JPEG = readFileSync(path.join(root, 'tests/fixtures/kyoto-0930.jpg'));

async function phone(fake, id, hash) {
  const page = await openApp(browser, origin, {
    backend: fake,
    session: { ...fake.sessionFor(id), expires_at: LATER },
    hash,
  });
  await page.clock.install({ time: new Date(NOW) });
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#app')?.children.length > 0);
  return page;
}
const tap = async (page, sel) => {
  await page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) throw new Error(`Nothing on the page matches ${s}`);
    el.click();
  }, sel);
  await page.waitForTimeout(150);
};
const has = (page, sel, re) =>
  page.waitForFunction(
    ([s, src]) => new RegExp(src).test(document.querySelector(s)?.innerText || ''),
    [sel, re.source],
  );
async function until(check, what) {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.fail(what);
}
const go = async (page, hash) => {
  await page.evaluate((h) => (location.hash = h), hash);
  await page.waitForTimeout(300);
};
// SHOTS=<folder> saves a picture of each screen, to look at by eye.
const shot = (page, name) =>
  process.env.SHOTS && page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') });
async function fits(page) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= PHONE.width, `${await page.evaluate(() => location.hash)} is ${width}px wide`);
}

test('a story shared with a friend: suggest, say yes, open; loves, comments, want to go; close again', async () => {
  const t0 = Date.now(),
    fake = fakeBackend({ at: () => Date.parse(NOW) + (Date.now() - t0) }),
    alex = fake.member('Alex'),
    sam = fake.member('Sam'),
    maya = fake.member(`Maya ${HOSTILE}`, 'maya@example.test');
  fake.befriend(alex, sam);
  fake.befriend(alex, maya);
  fake.befriend(sam, maya);
  // A trip that ended four days ago: Alex logged Kiyomizu, Sam logged Fushimi Inari, a photo each.
  const trip = fake.trip('Kyoto in July', '2027-07-10', '2027-07-16', [alex, sam]),
    kiyo = randomUUID(),
    inari = randomUUID(),
    pa = randomUUID(),
    ps = randomUUID();
  for (const [id, place, by, at] of [
    [kiyo, 'kyoto-kiyomizu', alex, '09:00'],
    [inari, 'kyoto-fushimi', sam, '13:00'],
  ])
    fake.stops.set(id, {
      id,
      trip_id: trip,
      place_id: place,
      day: '2027-07-12',
      arrived_at: at,
      left_at: null,
      est: false,
      note: null,
      logged_by: by,
      created_at: '2027-07-12T00:00:00.000Z',
    });
  for (const [id, stop, by] of [
    [pa, kiyo, alex],
    [ps, inari, sam],
  ]) {
    fake.photos.set(id, {
      id,
      trip_id: trip,
      stop_id: stop,
      added_by: by,
      caption: null,
      taken_at: '2027-07-12T10:00',
      width: 800,
      height: 600,
    });
    fake.files.set(`${trip}/${id}.jpg`, { body: JPEG, type: 'image/jpeg', owner: by });
  }
  // Sam hid their photo from viewers.
  fake.hides.push({ photo_id: ps, hidden_by: sam });

  // Alex opens the story, suggests Maya and chooses to share after the trip.
  const a = await phone(fake, alex, `#/story/t-${trip}`);
  await has(a, '.st-lock', /Only the 2 travellers can see this/);
  await tap(a, '.st-lock');
  await a.waitForSelector('.vw-sheet .vw-choices');
  await has(a, '.vw-state', /Closed\. Everyone has it on “Just us”/);
  await tap(a, `[data-action="vw-suggest"][data-id="${maya}"]`);
  await until(() => fake.viewers.length === 1, 'Maya was not suggested');
  await a.waitForSelector(`.vw-viewers [data-action="vw-more"][data-id="${maya}"]`);
  await has(a, '.vw-viewers', /Waiting for Sam to say yes/);
  await tap(a, 'input[name="vw-choice"][value="viewers_after"]');
  await until(() => fake.settings.get(`${trip}:${alex}`) === 'viewers_after', 'choice not saved');
  await has(a, '.vw-state', /Closed for now: Sam has it on “Just us”/);
  await fits(a);
  await shot(a, 'share-sheet');

  // Maya is not told anything yet.
  const m = await phone(fake, maya, '#/feed');
  await m.waitForSelector('.soc-stream');
  await m.waitForTimeout(500);
  assert.equal(await m.locator('.vw-trip').count(), 0, 'Maya was told before everyone agreed');

  // Sam says yes in Needs you, then opens the trip too.
  const s = await phone(fake, sam, '#/feed');
  await s.waitForSelector('.vw-need');
  await shot(s, 'needs-you');
  assert.match(
    await s.innerText('.vw-need'),
    /Let Maya .* see “Kyoto in July”\?[\s\S]*Alex suggested/,
  );
  assert.equal(await s.locator('.vw-need [data-injected]').count(), 0);
  await tap(s, '.vw-need [data-action="vw-yes"]');
  await until(() => fake.viewerYes.length === 2, 'Sam’s yes did not arrive');
  await go(s, `#/story/t-${trip}`);
  await s.waitForSelector('.st-lock');
  await tap(s, '.st-lock');
  await s.waitForSelector('.vw-sheet .vw-choices');
  await tap(s, 'input[name="vw-choice"][value="viewers_after"]');
  await until(() => fake.settings.get(`${trip}:${sam}`) === 'viewers_after', 'Sam’s choice');
  await has(s, '.vw-state', /Open to the friends every traveller said yes to/);
  await has(s, '.vw-viewers', /Can see the story/);
  await tap(s, '[data-action="close-modal"]');

  // Maya finds it in her Feed and opens it: the hidden photo is not there, nor any way to edit.
  await m.reload();
  await m.waitForSelector(`.vw-trip[href="#/story/t-${trip}"]`);
  assert.match(await m.innerText('.vw-trip'), /Kyoto in July[\s\S]*Alex and Sam/);
  await m.waitForSelector('.vw-trip .vw-cover img[src]');
  // The posts stand on their own, never inside the "Needs you" column.
  assert.equal(await m.locator('.soc-rail .soc-stream').count(), 0);
  assert.equal(await m.locator('.soc-none:visible').count(), 0);
  await shot(m, 'feed');
  await tap(m, '.vw-trip');
  await m.waitForSelector('#story-timeline .st-stop');
  await has(m, '.st-lock', /Shared with you/);
  assert.equal(await m.locator('.ed-open').count(), 0, 'a viewer was offered to edit');
  await m.waitForSelector('#story-timeline .st-photo img');
  assert.equal(await m.locator('#story-timeline .st-photo').count(), 1, 'the hidden photo showed');

  // She loves Kiyomizu, wants to go there, and comments.
  await tap(m, '#st-stop-0 [data-action="story-love"]');
  await until(() => fake.loves.length === 1 && fake.loves[0].account_id === maya, 'no love');
  await tap(m, '#st-stop-0 [data-action="story-want"]');
  await until(() => fake.saves.length === 1, 'want to go did not reach the travellers');
  await tap(m, '#st-stop-0 [data-action="story-stop"]');
  await m.waitForSelector('.st-sheet .vw-say textarea');
  await m.fill('.st-sheet .vw-say textarea', `Going next spring ${HOSTILE}`);
  await tap(m, '.st-sheet .vw-say button[type="submit"]');
  await until(() => fake.comments.size === 1, 'the comment was not sent');
  await has(m, '#st-sheet-talk', /1 comment[\s\S]*You[\s\S]*Going next spring/);
  await shot(m, 'viewer-comment');
  assert.equal(await m.locator('[data-injected]').count(), 0, 'someone’s words became markup');
  assert.equal(await m.evaluate(() => window.__ran === true), false);
  await fits(m);

  // Alex sees all of it: Maya's face on the heart, her comment, and where the story sent her.
  await a.reload();
  await a.waitForSelector('#story-timeline .st-stop');
  await has(a, '.st-lock', /The travellers and 1 friend can see this/);
  await a.waitForSelector('#st-stop-0 .vw-love .st-faces .st-avatar');
  await has(a, '#st-stop-0', /1 comment/);
  await has(a, '.st-ripples', /Maya[\s\S]*saved/);
  await shot(a, 'traveller-story');
  // A traveller can remove any comment on the trip.
  await tap(a, '#st-stop-0 [data-action="story-stop"][data-to="comments"]');
  await a.waitForSelector('.st-sheet [data-action="vw-unsay"]');
  await tap(a, '.st-sheet [data-action="vw-unsay"]');
  await until(() => fake.comments.size === 0, 'the comment was not removed');
  await has(a, '#st-sheet-talk', /No comments yet/);

  // Sam alone closes the trip again: it leaves Maya's Feed at once, and the story with it.
  await tap(s, '.st-lock');
  await s.waitForSelector('.vw-sheet .vw-choices');
  await tap(s, 'input[name="vw-choice"][value="travellers"]');
  await until(() => fake.settings.get(`${trip}:${sam}`) === 'travellers', 'Sam did not close it');
  await go(m, '#/feed');
  await m.reload();
  await m.waitForSelector('.soc-stream');
  await m.waitForTimeout(600);
  assert.equal(await m.locator('.vw-trip').count(), 0, 'the closed trip stayed in the Feed');
  await go(m, `#/story/t-${trip}`);
  await has(m, '#app', /no longer shared with you/);

  for (const p of [a, s, m]) {
    assert.deepEqual(p.errors, []);
    await p.context().close();
  }
});
