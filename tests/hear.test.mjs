// "Hear it" on Next up and the big view (src/hear.js). Run `npm run build` first.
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

const STATE = {
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 3, kyoto: 2 },
  startDate: '2027-07-10',
  stays: { tokyo: { label: 'Hotel Gracery', address: '', lat: 35.6951, lon: 139.7016 } },
};
const ticket = (over) => ({
  id: 'tabcdef1',
  title: 'Sushi counter',
  kind: 'food',
  day: '2027-07-11',
  at: '13:00',
  ref: 'QX-7781',
  place: '',
  spot: { label: 'Sushi', address: '', lat: 35.6896, lon: 139.7006 },
  imgs: [],
  ...over,
});
const TRAIN = ticket({
  id: 'tabcdef2',
  title: 'Nozomi 21',
  kind: 'train',
  day: '2027-07-13',
  at: '11:00',
  spot: null,
});
const EN = { lang: 'en-US', name: 'Samantha', localService: true },
  JA = { lang: 'ja_JP', name: 'Kyoko', localService: true },
  AWAY = { lang: 'en-US', name: 'Read on a server', localService: false };

// A phone with these voices. What it is asked to say lands in `said`; it talks until `hush()`.
async function open(clock, { voices = [EN, JA], tickets = [ticket()], more = {}, viewport } = {}) {
  const page = await openApp(browser, origin, {
    state: STATE,
    hash: '#/trip',
    tz: 'Asia/Tokyo',
    ...(viewport ? { viewport } : {}),
  });
  await page.addInitScript((list) => {
    window.said = [];
    window.stopped = 0;
    let queue = [];
    window.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text;
      }
    };
    window.hush = () => (queue = []);
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => list,
        addEventListener() {},
        get speaking() {
          return queue.length > 0;
        },
        get pending() {
          return queue.length > 1;
        },
        speak(u) {
          queue.push(u);
          said.push([u.text, u.lang, u.voice?.name || '']);
          if (queue.length === 1) setTimeout(() => u.onstart?.(), 0);
        },
        cancel() {
          queue = [];
          stopped++;
        },
      },
    });
  }, voices);
  await page.clock.install({ time: new Date(`${clock}+09:00`) });
  await page.evaluate(
    ([list, extra]) => {
      localStorage.setItem('tr-tickets', JSON.stringify(list));
      for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v);
    },
    [tickets, more],
  );
  await page.reload();
  await page.waitForSelector('#nu .nu-big');
  await page.waitForFunction(() => tapDone);
  return page;
}
const BTN = '[data-action="hr-say"]';
const words = (page) => page.evaluate(() => said.map((x) => x[0]).join(' '));

test('one tap on Today: what, when to leave, what is missing and what to bring', async () => {
  const page = await open('2027-07-13T10:05:00', {
    tickets: [TRAIN],
    more: {
      'tr-bring': JSON.stringify({
        '2027-07-13': {
          items: {
            charger: {
              s: 0,
              t: 'Chargers',
              ico: 'plug',
              of: 'tabcdef2',
              for: 'Nozomi 21',
              at: 660,
            },
          },
          own: {},
        },
      }),
    },
  });
  await page.click(`#nu ${BTN}`);
  assert.match(
    await words(page),
    /^Next up: Nozomi 21\. It leaves at 11 AM\. Leave in 10 minutes, by 10:15 AM\. .*Still missing: chargers, for Nozomi 21\. Check you have all your bags and room key to hand back\.$/,
  );
  assert.equal(await page.innerText(BTN), 'Stop');
  assert.match(await page.innerText('.toast'), /No sound\?/);
  // It ends by itself, also on a phone that never says so.
  await page.evaluate(() => hush());
  await page.clock.runFor(1500);
  assert.equal(await page.innerText(BTN), 'Hear it');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a place is also said in its own language, by the phone’s voice for it', async () => {
  const page = await open('2027-07-11T08:15:00');
  await page.click(`#nu ${BTN}`);
  const [title, local] = await page.evaluate(() => {
    const p = P[nuPick(rdDates()).place];
    return [p.name, p.local.name];
  });
  const said = await page.evaluate(() => window.said);
  assert.deepEqual(said[0], [`Next up: ${title}.`, 'en-US', '']);
  assert.deepEqual(said[1], [local, 'ja-JP', '']);
  assert.match(said[2][0], /^Leave by about /);
  await page.context().close();
  // No Japanese on this phone: the same sentences without it.
  const plain = await open('2027-07-11T08:15:00', { voices: [EN] });
  await plain.click(`#nu ${BTN}`);
  assert.deepEqual(await plain.evaluate(() => window.said), [said[0], said[2]]);
  await plain.context().close();
});

test('only the phone’s own voices: never one read elsewhere, and no voice, no button', async () => {
  for (const voices of [[], [AWAY], [JA]]) {
    const page = await open('2027-07-11T12:15:00', { voices });
    assert.equal(await page.locator(BTN).count(), 0);
    await page.context().close();
  }
  const page = await open('2027-07-11T12:15:00', { voices: [AWAY, EN] });
  await page.click(`#nu ${BTN}`);
  for (const [, , voice] of await page.evaluate(() => said)) assert.equal(voice, 'Samantha');
  await page.context().close();
});

test('stops on a second tap, on leaving, on Done, and when the phone is put away', async () => {
  const page = await open('2027-07-11T12:15:00');
  const talks = () => page.evaluate(() => speechSynthesis.speaking);
  await page.click(`#nu ${BTN}`);
  assert.ok(await talks());
  await page.click(`#nu ${BTN}`);
  assert.equal(await talks(), false);
  await page.click(`#nu ${BTN}`);
  await page.click('#nu a.nu-big');
  await page.waitForSelector('#hu');
  assert.equal(await talks(), false);
  await page.click(`#hu ${BTN}`);
  assert.ok(await talks());
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
  });
  assert.equal(await talks(), false);
  assert.equal(await page.innerText(`#hu ${BTN}`), 'Hear it');
  await page.click(`#hu ${BTN}`);
  await page.click('#hu [data-action="nu-done"]');
  assert.equal(await talks(), false);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a voice that never starts says so instead of staying on Stop', async () => {
  const page = await open('2027-07-11T12:15:00');
  await page.evaluate(() => (speechSynthesis.speak = () => {}));
  await page.click(`#nu ${BTN}`);
  await page.clock.runFor(7000);
  assert.match(await page.innerText('.toast'), /voice didn’t start/);
  assert.equal(await page.innerText(BTN), 'Hear it');
  await page.context().close();
});

test('every hour of the trip in whole sentences, with no hotel name or booking number', async () => {
  const page = await open('2027-07-10T08:00:00', {
    tickets: [
      ticket(),
      TRAIN,
      ticket({ id: 'tabcdef3', title: 'Dinner', at: '19:30', day: '2027-07-12' }),
      ticket({
        id: 'tabcdef4',
        title: 'Ryokan Yachiyo',
        spot: { label: 'Yachiyo', address: '', lat: 35.0116, lon: 135.787 },
        kind: 'stay',
        at: '15:00',
        day: '2027-07-13',
      }),
    ],
  });
  const all = new Set();
  for (let day = 10; day <= 14; day++)
    for (let h = 6; h <= 23; h++) {
      await page.clock.setFixedTime(
        new Date(`2027-07-${day}T${String(h).padStart(2, '0')}:10:00+09:00`),
      );
      const [said, title] = await page.evaluate(() => {
        const dates = rdDates(),
          e = nuPick(dates),
          d = rdDayList()[tpDays(dates.first, dates.today)];
        const lines = hrSay(e, nuMins(tlNow()), d.to || d.city, dates.today);
        return [
          lines
            .filter((x) => !x.lang)
            .map((x) => x.t)
            .join(' '),
          e ? hrPlain(hrShy(e.title)) : 'Nothing next',
        ];
      });
      const at = `${day} July, ${h}:10: ${said}`;
      if (process.env.SHOW && !all.has(said)) console.log(at);
      all.add(said);
      assert.ok(said.toLowerCase().includes(title.toLowerCase()), at);
      assert.doesNotMatch(said, /undefined|null|NaN|false|Gracery|Yachiyo|QX-|·|\d min\b/, at);
      assert.doesNotMatch(said, /\.\.|\s\s|\s[.,]|[^.?]$/, at);
      assert.ok(said.length < 420, at);
    }
  assert.ok(all.size > 20);
  // Checking in after the train is not a ride from the bed in Tokyo.
  assert.ok(all.has('Next up: your stay. Check-in is at 3 PM. That’s in 50 minutes.'));
  await page.context().close();
});

test('short forms are said whole', async () => {
  const page = await open('2027-07-11T12:15:00');
  assert.deepEqual(
    await page.evaluate(() =>
      [
        'About 1 h 20 by car',
        '25–40 min by train',
        '1 h 20–1 h 40 by bus',
        '2 h by bus',
        '1 min walk',
        '8:30 am · 1 h',
      ].map(hrPlain),
    ),
    [
      'About 1 hour 20 minutes by car',
      '25 to 40 minutes by train',
      '1 hour 20 minutes to 1 hour 40 minutes by bus',
      '2 hours by bus',
      '1 minute walk',
      '8:30 AM, 1 hour',
    ],
  );
  await page.context().close();
});

test('fits small phones, and can be tapped', async () => {
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    const page = await open('2027-07-11T08:15:00', { viewport });
    for (const go of [null, '#nu a.nu-big']) {
      if (go) await page.click(go).then(() => page.waitForSelector('#hu'));
      const box = await page.locator(BTN).boundingBox();
      assert.ok(box.height >= 44 && box.width >= 44, JSON.stringify(box));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await page.context().close();
  }
});
