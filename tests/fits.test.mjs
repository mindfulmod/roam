// Where the parts added on one day (25 Dec 2026) meet: trip settings, the days of a group, the drawn
// calendar and the getting-around card, on small phones and with large text. Nothing cut, nothing said
// twice. Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, drawn, go, IPHONE } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const TRIP = {
  budget: { origin: 'toronto', currency: 'CAD' },
  trip: ['copenhagen'],
  days: { copenhagen: 7 },
  startDate: '2027-05-15',
  people: 2,
  kids: 'baby',
  gentle: true,
};

test('trip settings show each answer whole on a phone', async () => {
  for (const width of [320, 390]) {
    const p = await openApp(browser, origin, {
      state: TRIP,
      hash: '#/trip',
      viewport: { width, height: 844 },
    });
    await drawn(p);
    const cut = await p.evaluate(() => {
      const box = document.querySelector('.trip-settings'),
        pen = document.createElement('canvas').getContext('2d');
      box.open = true;
      return [...box.querySelectorAll('select')]
        .filter((s) => {
          const cs = getComputedStyle(s);
          pen.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
          const words = pen.measureText(s.selectedOptions[0].textContent).width;
          return (
            words > s.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + 1
          );
        })
        .map((s) => s.id);
    });
    assert.deepEqual(cut, [], `at ${width} px`);
    // Two reasons for slow days are one line each, and do not repeat one another.
    const pace = await p.$$eval('.kd-pace', (l) => l.map((x) => x.textContent));
    assert.equal(pace.filter((t) => /two things/.test(t)).length, 1);
    assert.deepEqual(p.errors, []);
    await p.context().close();
  }
});

test('with large text the calendar’s road stays under the numbers', { skip: IPHONE }, async () => {
  const p = await openApp(browser, origin, { state: TRIP, hash: '#/trip', textScale: 200 });
  await drawn(p);
  await p.evaluate(() => {
    document.querySelector('.trip-settings').open = true;
    pikOpen(document.querySelector('#trip-date'));
  });
  await p.waitForSelector('.pik-day.away');
  const over = await p.$$eval('.pik-day.away', (days) =>
    days
      .filter((d) => {
        const words = document.createRange();
        words.selectNodeContents(d.querySelector('span'));
        const road = parseFloat(getComputedStyle(d, '::after').height) + 1;
        return words.getBoundingClientRect().bottom > d.getBoundingClientRect().bottom - road + 1;
      })
      .map((d) => d.textContent),
  );
  assert.deepEqual(over, []);
  await p.context().close();
});

test(
  'changing a trip with large text: names and buttons stay apart',
  { skip: IPHONE },
  async () => {
    const p = await openApp(browser, origin, { state: TRIP, hash: '#/trip', textScale: 200 });
    await drawn(p);
    for (const view of ['days', 'swap']) {
      await p.evaluate(async (view) => {
        await loadTap();
        document.querySelector('[data-action="chg-open"][data-id="menu"]').click();
        document.querySelector(`[data-action="chg-go"][data-id="${view}"]`).click();
      }, view);
      await p.waitForSelector('.chg-cities li, .chg-picks button');
      const over = await p.$$eval('.chg-cities li > *, .chg-picks button > *', (parts) =>
        parts
          .filter((x) => {
            const words = document.createRange();
            words.selectNodeContents(x);
            const a = words.getBoundingClientRect();
            return (
              [...x.parentElement.children].some((y) => {
                const b = y.getBoundingClientRect();
                return (
                  y !== x &&
                  Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
                  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
                );
              }) || a.right > x.closest('li, button').getBoundingClientRect().right + 1
            );
          })
          .map((x) => x.textContent),
      );
      assert.deepEqual(over, [], view);
      await p.evaluate(() => document.querySelector('dialog[open]')?.close());
    }
    await p.context().close();
  },
);

test('getting around says a thing once', async () => {
  const p = await openApp(browser, origin, { hash: '#/city/isle-of-skye?tab=arrival&card=all' });
  await drawn(p);
  await p.waitForSelector('#qg-around');
  const words = await p.$eval('#qg-around', (x) => x.textContent);
  assert.equal(words.match(/passing places/g).length, 2, 'the verdict and the tip, no third time');
  // A note that adds something stays.
  assert.deepEqual(
    await p.evaluate(() => [
      qgSaid('Walk the harbour; buses and ferries.', 'Buses and ferries. Walk along the harbour.'),
      qgSaid('Ferries to Moorea take 45 minutes.', 'Ferries to Moorea leave from Papeete.'),
      qgSaid('Rent a car for the lakes.', 'Buses run along the shore.'),
    ]),
    [true, false, false],
  );
  await go(p, '#/city/tahiti?tab=arrival&card=all');
  await p.waitForSelector('#qg-around');
  assert.match(await p.$eval('#qg-around', (x) => x.textContent), /take 45 minutes/);
  await p.context().close();
});
