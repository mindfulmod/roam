// When to book. Before a first trip the worry is less "what" than "when": book too soon and plans
// may move; too late and it is gone. Most people over-book out of that fear (every sight, every
// meal) and then feel tied down. So the Book step (src/planstart.js) answers three things, with
// this trip's own dates:
//   - by when: each booking row gets a real date ("By 26 Apr") from the first day, a little
//     sooner in busy weeks (June to August, late December)
//   - when tickets open: famous sights that only sell a set time ahead get the day they open,
//     worked out from the day they sit on in the plan (Ghibli Museum on the 10th of the month
//     before, Colosseum 30 days ahead...). Japan's trains open one month before, so no need
//     to book them early.
//   - what can wait: the count of places that need no booking, and the things to sort on arrival,
//     plus how to keep bookings free to change.
// The same opening days show in Ready to go's "Book ahead" row (src/ready.js).
//
// Opening rules from the official pages (Dec 2026). Machu Picchu has no fixed release; the
// lead time is the usual advice for its busy months.
const BW_OPEN = {
  'tokyo-ghibli-museum': {
    m10: 1,
    at: '10:00 Japan time',
    src: 'https://ghibli-museum.jp/en/tickets/',
  },
  'rome-colosseum-and-roman-forum': {
    d: 30,
    src: 'https://colosseo.it/en/visit/opening-times-and-tickets/',
  },
  'paris-eiffel-tower': {
    d: 60,
    src: 'https://www.toureiffel.paris/en/news/visit/all-our-tips-buying-ticket-visit-eiffel-tower',
  },
  'amsterdam-anne-frank-house': {
    tue: 42,
    at: '10:00 Amsterdam time',
    src: 'https://www.annefrank.org/en/museum/tickets/',
  },
  'cusco-machu-picchu': {
    lead: 75,
    peak: [6, 7, 8],
    off: 21,
    src: 'https://www.machupicchu.gob.pe/',
  },
};
const BW_JR = 'https://jr-shinkansen.net/en/articles/faq011/',
  BW_DOT = 'https://www.transportation.gov/individuals/aviation-consumer-protection/buying-ticket';

const bwDay = (iso, n) => {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const bwFmt = (iso) =>
  dateGB(new Date(iso + 'T12:00:00Z'), { day: 'numeric', month: 'short', timeZone: 'UTC' });
// Busy weeks book up sooner: summer holidays and the end of the year.
const bwBusy = (iso) => {
  const m = +iso.slice(5, 7),
    d = +iso.slice(8, 10);
  return (m >= 6 && m <= 8) || (m === 12 && d >= 15) || (m === 1 && d <= 5);
};

// The day each place sits on in the plan, by id (first time it shows).
function bwPlaceDays() {
  const out = new Map();
  if (!S.startDate) return out;
  rdDayList().forEach((d, i) => {
    for (const p of d.items || []) if (!out.has(p.id)) out.set(p.id, bwDay(S.startDate, i));
  });
  return out;
}

// When a place's tickets open for its day: { open, at, src } or { by, src } for lead-time places.
function bwOpens(id, visit) {
  const r = BW_OPEN[id];
  if (!r || !visit) return null;
  if (r.m10) {
    const d = new Date(visit.slice(0, 7) + '-10T12:00:00Z');
    d.setUTCMonth(d.getUTCMonth() - 1);
    return { open: d.toISOString().slice(0, 10), at: r.at, src: r.src };
  }
  if (r.d) return { open: bwDay(visit, -r.d), src: r.src };
  if (r.tue) {
    // The Tuesday on or before six weeks ahead.
    const d = new Date(bwDay(visit, -r.tue) + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 5) % 7));
    return { open: d.toISOString().slice(0, 10), at: r.at, src: r.src };
  }
  const lead = r.peak.includes(+visit.slice(5, 7)) ? r.lead : r.off;
  return { by: bwDay(visit, -lead), src: r.src };
}

// The first day this trip rides a train in Japan, if it does (seats open one month before).
function bwJapanTrain() {
  if (!S.startDate) return '';
  let i = 0;
  for (const d of rdDayList()) {
    if (d.to && d.city.country === 'Japan' && /train|rail|shinkansen/i.test(d.leg?.mode || ''))
      return bwDay(S.startDate, i);
    i++;
  }
  return '';
}

// A short dated line for a booking row of the Book step, or '' to keep the plain one.
function bwWhen(id) {
  if (!S.startDate) return '';
  const today = tlToday(),
    busy = bwBusy(S.startDate);
  const lead = { 'rd-flights': busy ? 100 : 75, 'rd-stays': busy ? 75 : 45 }[id];
  if (lead) {
    const by = bwDay(S.startDate, -lead);
    return today >= by ? 'Now is a good time' : `By ${bwFmt(by)}${busy ? ' · busy season' : ''}`;
  }
  if (id === 'pl-trains') {
    const t = bwJapanTrain();
    if (!t) return '';
    const open = bwDay(t, -30);
    return today >= open ? 'Seats are open' : `Seats open ${bwFmt(open)}`;
  }
  if (id === 'rd-book') {
    const opens = bwTickets().filter((x) => x.open && x.open > today);
    return opens.length ? `First opens ${bwFmt(opens[0].open)}` : '';
  }
  return '';
}

// Must-book places of the plan with a known opening day, soonest first.
function bwTickets() {
  const days = bwPlaceDays(),
    out = [];
  for (const [id, visit] of days) {
    const o = bwOpens(id, visit);
    if (o && P[id]) out.push({ id, name: P[id].name, visit, ...o });
  }
  return out.sort((a, b) => (a.open || a.by).localeCompare(b.open || b.by));
}

// "Opens 10 Jun, 10:00 Japan time" / "Open now" / "Book by 3 Apr".
function bwTicketLine(x, today = tlToday()) {
  if (x.by) return today >= x.by ? 'Book now' : `Book by ${bwFmt(x.by)}`;
  return x.open > today ? `Opens ${bwFmt(x.open)}${x.at ? `, ${x.at}` : ''}` : 'Open now';
}

const bwTicketList = (list) =>
  `<ul class="bw-open">${list
    .map(
      (x) =>
        `<li><button class="bw-pic" data-action="place" data-id="${x.id}" aria-label="Open ${esc(x.name)}">${photoTag(x.id, '', true, true)}</button><span><b>${esc(x.name)}</b><small>${icon('calendar')}${esc(bwTicketLine(x))}</small></span>${external(x.src, `${icon('external')}<span class="sr-only">Official tickets for ${esc(x.name)}</span>`, 'iconbtn')}</li>`,
    )
    .join('')}</ul>`;

// Below the Book list: tickets that open on a set day, then two quiet folds.
function bwExtraHtml() {
  const tickets = bwTickets(),
    train = bwJapanTrain(),
    places = rdDayList().flatMap((d) => d.items || []),
    free = places.filter((p) => !rdMust(p) && p.reservation !== 'Recommended').length,
    us = S.trip.some((id) => C[id]?.country === 'United States');
  const calm = [
    ['moon', 'Stays', 'Pick free cancellation. Book early, change later.'],
    [
      'plane',
      'Flights',
      'The cheapest fares rarely change. If dates may move, pay a little for one that can.',
    ],
    us && [
      'clock',
      '24 hours',
      'Flights to or from the US, bought from the airline 7+ days ahead, can be cancelled free within a day.',
    ],
    train && [
      'train',
      'Japan trains',
      'Seats only open one month before. Nothing to do until then.',
    ],
  ].filter(Boolean);
  const later = [
    ['food', 'Most meals'],
    ['card', 'Transit card'],
    ['taxi', 'Rides in town'],
    ['bag', 'Shopping'],
  ];
  return `${tickets.length ? `<p class="bw-h">${icon('calendar')}Tickets open on a set day</p>${bwTicketList(tickets)}` : ''}${
    places.length
      ? `<p class="bw-free">${icon('check')}<span><b>${free} of ${places.length}</b> places: just turn up</span></p>`
      : ''
  }<details class="soft-fold bw-fold"><summary>Keep it free to change</summary><ul class="bw-calm">${calm
    .map(([ic, t, line]) => `<li>${icon(ic)}<span><b>${t}</b> ${line}</span></li>`)
    .join('')}</ul>${us ? `<p class="bw-src">${external(BW_DOT, 'US rule ↗')}</p>` : ''}${
    train ? `<p class="bw-src">${external(BW_JR, 'JR seat sales ↗')}</p>` : ''
  }</details><details class="soft-fold bw-fold"><summary>Fine to sort when you land</summary><ul class="bw-later">${later
    .map(([ic, t]) => `<li>${icon(ic)}<span>${t}</span></li>`)
    .join('')}</ul></details>`;
}
