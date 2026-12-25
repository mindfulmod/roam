// Browser checks for A few words (src/words.js): hello, thank you and the like, one at a time in the
// last weeks before a trip, said aloud where the phone has the voice. Run `npm run build` first.
// SHOTS=folder also saves pictures of the row and the sheet.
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

const trip = (cities, more = {}) => ({
  budget: { origin: 'toronto', currency: 'CAD' },
  trip: cities,
  days: Object.fromEntries(cities.map((id) => [id, 3])),
  startDate: '2027-07-10',
  people: 4,
  ...more,
});
async function plan(state, clock, { voices = [], languages = ['en-CA'], ...opt } = {}) {
  const page = await openApp(browser, origin, { state, hash: '#/trip', ...opt });
  await page.addInitScript(
    ([langs, speaks]) => {
      window.said = [];
      Object.defineProperty(navigator, 'languages', { get: () => langs });
      Object.defineProperty(navigator, 'language', { get: () => langs[0] });
      Object.defineProperty(window, 'speechSynthesis', {
        value: {
          getVoices: () => speaks.map((lang) => ({ lang, name: lang, localService: true })),
          speak: (u) => window.said.push([u.text, u.lang, u.rate]),
          cancel() {},
          addEventListener() {},
        },
      });
      window.SpeechSynthesisUtterance = function (text) {
        Object.assign(this, { text });
      };
    },
    [languages, voices],
  );
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  await page.waitForSelector('.trippage .tripcover');
  return page;
}
const text = async (page, at) => (await page.textContent(at)).trim();

test('a word every few days through the last two weeks, by the calendar alone', async () => {
  const page = await plan(trip(['tokyo', 'kyoto']), '2027-06-25T10:00:00');
  assert.doesNotMatch(await text(page, '.tw-row'), /in Japanese/, 'not yet: 15 days left');
  const days = await page.evaluate(() =>
    Array.from({ length: 14 }, (_, i) =>
      twPick({ first: '2027-07-10', today: tpShift('2027-07-10', i - 14) }),
    ).map((p) => p.now.id + ' ' + p.word.k),
  );
  assert.deepEqual([...new Set(days)], ['words hello', 'words thanks', 'words sorry', 'words no']);
  assert.equal(days.filter((x) => x.endsWith('thanks')).length >= 3, true);
  await page.clock.setSystemTime(new Date('2027-07-01T10:00:00'));
  await page.reload();
  await page.waitForSelector('.tw-row');
  assert.match(await text(page, '.tw-row'), /ありがとうございます.*Thank you in Japanese/);
  assert.deepEqual(page.errors, []);
});

test('the sheet: one word, heard, then slower, and the others a tap away', async () => {
  const page = await plan(trip(['tokyo']), '2027-06-27T10:00:00', { voices: ['ja_JP'] });
  await page.click('.tw-row');
  assert.equal(await text(page, '.wa-word'), 'こんにちは');
  assert.equal(await page.locator('.wa-word').count(), 1, 'one at a time');
  assert.equal(await text(page, '[data-action="wa-hear"]'), 'Hear it');
  await page.click('[data-action="wa-hear"]');
  assert.equal(await text(page, '[data-action="wa-hear"]'), 'Slower');
  await page.click('[data-action="wa-hear"]');
  const said = await page.evaluate(() => window.said);
  assert.deepEqual(
    said.map((x) => x.slice(0, 2)),
    [
      ['こんにちは', 'ja-JP'],
      ['こんにちは', 'ja-JP'],
    ],
  );
  assert.ok(said[1][2] < said[0][2]);
  await page.click('.wa-words .chip:has-text("Excuse me")');
  assert.equal(await text(page, '.wa-word'), 'すみません');
  assert.match(await text(page, '.tw-sheet .tw-line'), /calls a waiter/);
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Excuse me');
  assert.equal(await page.locator('.wa-langs, [data-action="tw-done"]').count(), 0, 'no ticks');
  await page.click('.wa-more');
  await page.waitForSelector('.say-grid');
  assert.deepEqual(page.errors, []);
});

test('no voice, no button; what a man says and what a woman says', async () => {
  const mute = await plan(trip(['bangkok']), '2027-07-01T10:00:00');
  await mute.click('.tw-row');
  assert.equal(await mute.locator('[data-action="wa-hear"]').count(), 0);
  assert.ok(await text(mute, '.wa-sound'), 'still an easy way to say it');
  const thai = await plan(trip(['bangkok']), '2027-07-01T10:00:00', { voices: ['th-TH'] });
  // Also while the last script is still on its way.
  await thai.route('**/tap.*.js', () => {});
  await thai.reload();
  await thai.click('.tw-row');
  await thai.click('[data-action="wa-hear"]');
  assert.equal(await thai.evaluate(() => tapDone), false);
  assert.deepEqual(await thai.evaluate(() => window.said.map((x) => x[0])), [
    'ขอบคุณครับ',
    'ขอบคุณค่ะ',
  ]);
  const takes = await thai.evaluate(() => sayTakes('Obrigado / Obrigada'));
  assert.deepEqual(takes, ['Obrigado', 'Obrigada']);
});

// Hungary has no books or films of its own yet: if data/taste.json gets some, pick another.
test('for any country with a language to learn, in its last four weeks', async () => {
  const early = await plan(trip(['budapest']), '2027-06-01T10:00:00');
  assert.ok(await early.evaluate(() => S.trip.every((id) => C[id].say && !C[id].taste)));
  assert.equal(await early.locator('.tw-row').count(), 0);
  const page = await plan(trip(['budapest']), '2027-06-14T10:00:00');
  await page.click('.tw-row');
  assert.equal(await text(page, '.wa-word'), 'Jó napot');
  assert.equal(await page.locator('.tw-sheet h3').count(), 0, 'no empty list under it');
  const uk = await plan(trip(['london']), '2027-07-05T10:00:00');
  assert.ok(!(await uk.evaluate(() => twList().some((x) => x.k === 'say'))), 'English already');
});

test('several languages share the time, and one you speak is left out', async () => {
  const page = await plan(trip(['paris', 'rome', 'vienna']), '2027-06-27T10:00:00');
  const ws = () =>
    page.evaluate(() =>
      twList()
        .at(-1)
        .ws.map((w) => w.l.name + ' ' + w.k),
    );
  assert.deepEqual(await ws(), [
    'French hello',
    'French thanks',
    'Italian hello',
    'Italian thanks',
    'German hello',
    'German thanks',
  ]);
  await page.click('.tw-row');
  await page.click('.wa-langs .chip:has-text("Italian")');
  assert.equal(await text(page, '.wa-word'), 'Buongiorno');
  const fr = await plan(trip(['paris', 'rome']), '2027-06-27T10:00:00', {
    languages: ['fr-CA', 'en-CA'],
  });
  assert.match(await text(fr, '.tw-row'), /Buongiorno/);
  assert.equal(await fr.evaluate(() => waList('Canada').length), 4);
  const hk = await plan(trip(['hong-kong', 'shanghai']), '2027-06-27T10:00:00', {
    languages: ['zh-CN'],
  });
  assert.deepEqual(await hk.evaluate(() => [...new Set(waList('Canada').map((w) => w.l.name))]), [
    'Cantonese',
  ]);
});

test('pictures', { skip: !process.env.SHOTS }, async () => {
  for (const [name, state, viewport, dark] of [
    ['tokyo-390', trip(['tokyo']), { width: 390, height: 844 }],
    ['three-320', trip(['lisbon', 'rome', 'tbilisi']), { width: 320, height: 568 }],
    ['bangkok-dark', trip(['bangkok']), { width: 390, height: 844 }, true],
    ['split-1280', trip(['dubrovnik']), { width: 1280, height: 800 }],
  ]) {
    const page = await plan(state, '2027-07-01T10:00:00', {
      viewport,
      voices: ['ja-JP', 'th-TH', 'it-IT', 'hr-HR', 'pt-PT'],
    });
    if (dark) await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
    await page.locator('.tw-row').scrollIntoViewIfNeeded();
    await page.locator('.tw-row').screenshot({ path: `${process.env.SHOTS}/${name}-row.png` });
    await page.click('.tw-row');
    await page.waitForSelector('.tw-sheet .tw-win svg');
    const wide = await page.evaluate(() => $('.modal').scrollWidth - $('.modal').clientWidth);
    assert.ok(wide <= 0, `${name}: nothing runs off the side`);
    await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
  }
});
