// Published travel times to places out of town (data/reach.json): shown without "about" and with
// their source, counted from the town only, and "about" kept on every other leg. Run
// `npm run build` first.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, serveDist } from './helpers.mjs';

let server, browser, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const STATE = {
  trip: ['kyoto', 'hiroshima'],
  days: { kyoto: 3, hiroshima: 2 },
  startDate: '2027-07-10',
  stays: { kyoto: { label: 'Gion inn', address: 'Gion', lat: 35.0037, lon: 135.7751 } },
};

test('a published time stands without about, there and back; the rest keep about', async () => {
  const page = await openApp(browser, origin, { state: STATE, hash: '#/city/kyoto' });
  await page.waitForFunction(() => P['kyoto-nara']?.road && P['hiroshima-daisho-in-temple']?.road);
  const got = await page.evaluate(() => {
    const words = (a, b, c) => mvLegWords(mvLeg(a, b, C[c])),
      stay = S.stays.kyoto,
      nara = P['kyoto-nara'];
    return {
      there: words(stay, nara, 'kyoto'),
      back: words(nara, stay, 'kyoto'),
      min: mvLeg(stay, nara, C.kyoto).min,
      island: words(
        P['hiroshima-itsukushima-shrine'],
        P['hiroshima-daisho-in-temple'],
        'hiroshima',
      ),
      far: words(P['kyoto-uji'], nara, 'kyoto'),
      town: words(stay, P['kyoto-kinkakuji'], 'kyoto'),
      long: mvSpan(80, 100),
    };
  });
  assert.equal(got.there, '45 min by JR rapid train from Kyoto Station');
  assert.equal(got.back, '45 min by JR rapid train to Kyoto Station');
  assert.ok(got.min > 60 && got.min <= 100, `leave-by adds the way to the station: ${got.min}`);
  assert.match(got.island, /walk/, 'two stops on the island are a walk, not the ferry');
  assert.match(got.far, /^About/, 'from Uji the Kyoto time does not count');
  assert.match(got.town, /^About/);
  assert.equal(got.long, '1 h 20–1 h 40');
  await page.context().close();
});

test("the place's page says how to get there and where the time comes from", async () => {
  const page = await openApp(browser, origin, { state: STATE, hash: '#/city/kyoto' });
  await page.waitForFunction(() => P['kyoto-nara']?.road);
  await page.evaluate(() => openPlace('kyoto-nara'));
  const box = page.locator('.mv-place');
  await box.waitFor();
  assert.match(await box.innerText(), /45 min from Kyoto Station\s+By JR rapid train/);
  const a = box.locator('a');
  assert.equal(await a.getAttribute('href'), 'https://www.japan-guide.com/e/e4107.html');
  assert.match(await a.innerText(), /japan-guide\.com/);
  await page.context().close();
});

test('Next up for a timed stop out of town: when to leave and which train', async () => {
  const page = await openApp(browser, origin, { state: STATE, hash: '#/trip', tz: 'Asia/Tokyo' });
  await page.clock.install({ time: new Date('2027-07-11T08:00:00+09:00') });
  await page.evaluate(() =>
    localStorage.setItem(
      'tr-tickets',
      JSON.stringify([
        {
          id: 'tabcdef1',
          title: 'Nara walk',
          kind: 'sight',
          day: '2027-07-11',
          at: '11:00',
          ref: '',
          place: 'kyoto-nara',
          imgs: [],
        },
      ]),
    ),
  );
  await page.reload();
  await page.waitForSelector('.rd-today .nu');
  const text = (await page.locator('#nu .nu-t').innerText()).replace(/\s+/g, ' ');
  assert.match(text, /11 am · leave by 9:\d\d am · 45 min by JR rapid train from Kyoto Station/);
  await page.context().close();
});
