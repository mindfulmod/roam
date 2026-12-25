// Paste a booking, get a ticket (src/booking.js): made-up confirmations in the shapes real ones take.
// Read right, or asked; never a guess. Run `npm run build` first.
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
  trip: ['rome', 'florence', 'venice'],
  days: { rome: 3, florence: 2, venice: 2 },
  startDate: '2027-05-10',
};
// Every name, code and address here is invented.
const TEXT = {
  airline: `Your booking is confirmed
Booking reference: QX7K2P
Booked on 12 Feb 2027
Passenger: Sam Example
Flight AC 890
Sun, 9 May 2027
Toronto (YYZ) 18:55 - Rome (FCO) 09:20 +1
Duration 8h 25min
Flight AC 891
Tue, 18 May 2027
Venice (VCE) 13:30 → Toronto (YYZ) 16:55
Check-in opens 24 hours before departure at 13:30`,
  airline2: `E-TICKET RECEIPT  Record locator: ABCDEF
ISSUED 03MAR27
BA 553 10MAY27 FCO-LHR DEP 0725 ARR 0915`,
  airline3: `Departing flight
Sun, May 9
7:05 PM – 9:30 AM+1
Toronto Pearson (YYZ) to Rome (FCO)
Air Example EX 401
Returning flight
Tue, May 18
1:30 PM – 4:55 PM
Venice (VCE) to Toronto (YYZ)
Air Example EX 402
Confirmation code: ZZTOP9
Free cancellation until May 2, 2027`,
  treni: `Trenitalia - Conferma acquisto
Codice prenotazione (PNR): K7TT2M
Frecciarossa 9518
Partenza: Roma Termini, giovedì 13 maggio 2027 ore 10:35
Arrivo: Firenze S.M.Novella 12:06
Carrozza 4 Posto 11A
Data acquisto: 01/04/2027`,
  italoEn: `Your train ticket
From Florence S.M.N. to Venezia S. Lucia
16/05/2027
Departure 11:20 Arrival 13:25
Ticket code: LM45RT
Coach 7 Seat 12`,
  hotel: `Thanks! Your booking in Rome is confirmed.
Hotel Esempio Roma
Address: Via dei Finti 12, 00184 Rome, Italy
Check-in: Monday, May 10, 2027 (from 3:00 PM)
Check-out: Thursday, May 13, 2027 (until 11:00 AM)
3 nights, 1 room
Confirmation number: 3920018845
PIN code: 1234
Free cancellation until May 7, 2027 11:59 PM`,
  hotel2: `Reservation at Casa Prova
Check-in 13/05/2027 14:00
Check-out 16/05/2027 10:00
Booking number 88123X`,
  amb: `Your booking for Uffizi Gallery is confirmed
Date: 05/06/2027
Time: 8:15
Order number: UF-55120
2 adults`,
  colos: `Parco archeologico - Your tickets
Colosseum and Roman Forum
Tuesday 11 May 2027, entry 09:00 - 09:15
Order no. 778120
Purchased on 2 April 2027`,
  table: `Your table at Trattoria Finta is confirmed
Party of 2
Friday, 14 May at 7:30
Confirmation #TF2219`,
  wrongday: `Dinner reservation at Osteria Prova
Monday 14 May 2027 at 8:00 PM`,
  two: `Guided tour options
Date: 11 May 2027
Start times 9:00 am 2:00 pm`,
  junk: `Hi! Looking forward to seeing you soon, love the plan`,
  jp: `新幹線 予約番号: 20458
2027年5月13日 10時33分発 のぞみ 225号`,
  us: `Your reservation at Example Bistro
05/14/2027 7:30 PM
Table for 4`,
  order: `Timed entry: Vatican Museums
05/12/2027
Valid from 05/15/2027
Entry time 10:30 am`,
  trap: `Train booking
Return ticket
Journey 1: Rome to Florence
Thu 13 May 2027 depart 10:35 arrive 12:06
Journey 2: Florence to Rome
Sun 16 May 2027 depart 17:10 arrive 18:45
Booking ref: PPQ112`,

  layover: `Reservation confirmed - PNR: MM4RTT
Sunday 9 May 2027
EX 100  Toronto (YYZ) to Frankfurt (FRA)
Boarding 17:20  Depart 18:05  Arrive 07:40 (+1)
Layover 1h 50m in Frankfurt
Monday 10 May 2027
EX 232  Frankfurt (FRA) to Rome (FCO)
Depart 09:30  Arrive 11:20  Terminal 3`,
  booking: `Booking confirmation
CONFIRMATION NUMBER: 4021.558.910
Hostal Inventado
Address
Calle Falsa 12, Venice

CHECK-IN
16
MAY 2027
Sunday
from 15:00
CHECK-OUT
18
MAY 2027
until 10:00
Tourist tax may apply`,
  german: `Buchungsnummer: 7HX22K
Zug ICE 123
Abfahrt: 13.05.2027 um 09.32 Uhr Rom
Ankunft: 12.10 Uhr Florenz`,
  tm: `Teatro La Fenice
La Prova, opera
Mon 17 May 2027
Doors 18:30 | Show 19:00
Order ID 55-1029`,
  gyg: `Your activity is booked!
St Mark's Basilica: Skip-the-line entry
May 17, 2027 at 9:30 AM
Meeting point: Museum side door
Booking code: GYG8842TT
Cancel before May 16, 9:30 AM for a full refund`,
  sched: `Your flight time has changed
Flight EX 402, 18 May 2027
Original departure 13:30
New departure 15:05
PNR: ZZTOP9`,
  range: `Table for 2
Osteria Prova
May 15, 2027 7:30 - 9:30 PM`,
  noyear: `Boarding pass
EX 402 18MAY VCE YYZ
Gate B12 Seat 14C Boarding 1250 Departure 1330`,
  phone: `Your visit to Doge's Palace
18 May 2027 10:00
Call +39 041 271 5911 or 10:00-18:00
Total 60.00 EUR card ending 4242`,
};
// kind|title|day|time|code, one per ticket; "?" lists the choices that are asked.
const WANT = {
  airline:
    'flight|Flight AC 890|2027-05-09|18:55|QX7K2P;flight|Flight AC 891|2027-05-18|13:30|QX7K2P',
  airline2: 'flight|Flight BA 553|2027-05-10|07:25|ABCDEF',
  airline3:
    'flight|Flight EX 401 to Rome|2027-05-09|19:05|ZZTOP9;flight|Flight EX 402|2027-05-18|13:30|ZZTOP9',
  treni: 'train|Train to Florence|2027-05-13|10:35|K7TT2M',
  italoEn: 'train|Train to Venice|2027-05-16|11:20|LM45RT',
  hotel: 'stay|Hotel Esempio Roma|2027-05-10||3920018845 · check-in from 3:00 pm',
  hotel2: 'stay|Casa Prova|2027-05-13||88123X · check-in from 2:00 pm',
  amb: 'sight|Uffizi Gallery|?2027-06-05,2027-05-06|?08:15,20:15|UF-55120',
  colos: 'sight|Colosseum and Roman Forum|2027-05-11|09:00|778120',
  table: 'food|Trattoria Finta|2027-05-14|?07:30,19:30|TF2219',
  wrongday: 'food|Osteria Prova|?2027-05-14|20:00|',
  two: 'sight||2027-05-11|?09:00,14:00|',
  junk: '',
  jp: 'train|Train|2027-05-13|10:33|20458',
  us: 'food|Example Bistro|2027-05-14|19:30|',
  order: 'sight|Vatican Museums|?2027-05-12,2027-05-15|10:30|',
  trap: 'train|Train to Florence|2027-05-13|10:35|PPQ112;train|Train to Rome|2027-05-16|17:10|PPQ112',
  layover:
    'flight|Flight EX 100|2027-05-09|18:05|MM4RTT;flight|Flight EX 232 to Rome|2027-05-10|09:30|MM4RTT',
  booking: 'stay|Hostal Inventado|2027-05-16||4021.558.910',
  german: 'train|Train|2027-05-13|09:32|7HX22K',
  tm: 'sight|Teatro La Fenice|2027-05-17|?18:30,19:00|55-1029',
  gyg: 'sight|St Mark’s Basilica|2027-05-17|09:30|GYG8842TT',
  sched: 'flight|Flight EX 402|2027-05-18|?13:30,15:05|ZZTOP9',
  range: 'food||2027-05-15|19:30|',
  noyear: 'flight|Flight EX 402|2027-05-18|13:30|',
  phone: 'sight|Doge’s Palace|2027-05-18|10:00|',
};
async function trip(state = STATE) {
  const page = await openApp(browser, origin, { state, hash: '#/trip', tz: 'Europe/Rome' });
  await page.clock.install({ time: new Date('2027-04-01T10:00:00+02:00') });
  await page.reload();
  await page.waitForFunction(
    () => typeof tapDone !== 'undefined' && tapDone && document.querySelector('.rd-card'),
  );
  // The reader is fetched when something is pasted; these tests also call it directly.
  await page.evaluate(() => Promise.all([loadCities(S.trip), keepsakeLoad()]));
  return page;
}

test('confirmations are read right, and what is unclear is asked', async () => {
  const page = await trip();
  await page.waitForFunction(() => tapDone);
  const got = await page.evaluate(
    (all) =>
      Object.fromEntries(
        Object.entries(all).map(([k, t]) => [
          k,
          cfRead(t, cfCtx())
            .map((x) =>
              [
                x.kind,
                x.title,
                x.days ? '?' + x.days : x.day,
                x.ats ? '?' + x.ats : x.at,
                x.ref,
              ].join('|'),
            )
            .join(';'),
        ]),
      ),
    TEXT,
  );
  assert.deepEqual(got, WANT);
  await page.close();
});

test('paste, answer what is asked, keep: Next up follows, and the text goes nowhere', async () => {
  const page = await trip();
  const sent = [];
  page.on('request', (r) => sent.push(r.url() + (r.postData() || '')));
  await page.evaluate(() => tkPouch());
  await page.click('.tk-sheet [data-action="cf-open"]');
  await page.fill('#cf-text', TEXT.amb);
  await page.click('.cf-form [type="submit"]');
  await page.waitForSelector('.cf-card');
  assert.ok(
    await page.isDisabled('.cf-check [type="submit"]'),
    'nothing is kept while it is unsure',
  );
  await page.click('.cf-chip[data-v="2027-05-06"]');
  assert.ok(await page.isDisabled('.cf-check [type="submit"]'));
  await page.click('.cf-chip[data-v="08:15"]');
  await page.fill('[data-cf="day"]', '2027-05-14');
  await page.click('.cf-check [type="submit"]');
  await page.waitForSelector('.tk-row');
  const kept = await page.evaluate(() => tkList());
  assert.equal(kept.length, 1);
  assert.deepEqual(
    [kept[0].title, kept[0].day, kept[0].at, kept[0].place, kept[0].ref],
    ['Uffizi Gallery', '2027-05-14', '08:15', 'florence-uffizi-gallery', 'UF-55120'],
  );
  // There and back in one paste: two tickets, and the train gives its travel day a leave-by.
  await page.click('.tk-sheet [data-action="cf-open"]');
  await page.fill('#cf-text', TEXT.trap);
  await page.click('.cf-form [type="submit"]');
  await page.waitForSelector('.cf-card:nth-of-type(2)');
  await page.click('.cf-check [type="submit"]');
  await page.waitForFunction(() => tkList().length === 3);
  // Pasted again it is the same ticket, not another.
  await page.click('.tk-sheet [data-action="cf-open"]');
  await page.fill('#cf-text', TEXT.trap);
  await page.click('.cf-form [type="submit"]');
  await page.click('.cf-check [type="submit"]');
  await page.waitForSelector('.tk-row');
  assert.equal(await page.evaluate(() => tkList().length), 3);
  await page.clock.setFixedTime(new Date('2027-05-13T08:00:00+02:00'));
  await page.evaluate(() => (closeModal(), route()));
  assert.match(
    (await page.innerText('#nu')).replace(/\s+/g, ' '),
    /Train to Florence 10:35 am · leave by/,
  );
  const store = await page.evaluate(() => JSON.stringify(localStorage));
  for (const secret of ['UF-55120', 'PPQ112', 'Journey']) {
    assert.ok(
      !sent.some((x) => decodeURIComponent(x).includes(secret)),
      `${secret} left the phone`,
    );
  }
  assert.ok(!store.includes('Journey 1'), 'the pasted text is not stored');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a hotel: only its address is searched, on a tap, and it becomes the stay', async () => {
  const page = await trip();
  const asked = [];
  await page.route('https://photon.komoot.io/**', (r) => {
    asked.push(new URL(r.request().url()).searchParams.get('q'));
    return r.fulfill({
      json: {
        features: [
          {
            geometry: { type: 'Point', coordinates: [12.4964, 41.9028] },
            properties: { name: 'Hotel Esempio', street: 'Via dei Finti', city: 'Rome' },
          },
        ],
      },
    });
  });
  await page.waitForFunction(() => tapDone);
  await page.evaluate(() => cfOpen());
  await page.fill('#cf-text', TEXT.hotel);
  await page.click('.cf-form [type="submit"]');
  await page.waitForSelector('.cf-card');
  assert.deepEqual(asked, []);
  await page.click('[data-action="cf-map"]');
  await page.click('[data-action="cf-spot"]');
  assert.match(asked.join(), /^Via dei Finti 12, 00184 Rome, Italy, Rome/);
  assert.doesNotMatch(asked.join(), /3920018845|1234/);
  await page.click('.cf-check [type="submit"]');
  await page.waitForSelector('.tk-row');
  assert.equal(await page.evaluate(() => S.stays.rome?.label), 'Hotel Esempio Roma');
  await page.close();
});

test('nothing to read: say so, with the form by hand one tap away; a small phone fits it', async () => {
  const page = await trip();
  await page.setViewportSize({ width: 320, height: 640 });
  await page.waitForFunction(() => tapDone);
  await page.evaluate(() => cfOpen());
  await page.fill('#cf-text', TEXT.junk);
  await page.click('.cf-form [type="submit"]');
  await page.waitForSelector('.cf-say button');
  await page.fill('#cf-text', TEXT.amb);
  await page.click('.cf-form [type="submit"]');
  await page.waitForSelector('.cf-card');
  const wide = await page.$eval('.modal', (m) => m.scrollWidth - m.clientWidth);
  assert.ok(wide <= 0, `${wide}px too wide`);
  await page.click('[data-action="cf-open"]');
  await page.fill('#cf-text', TEXT.junk);
  await page.click('.cf-form [type="submit"]');
  await page.click('.cf-say button');
  await page.waitForSelector('.tk-form');
  await page.close();
});
