// When to book. Before a first trip the worry is less "what" than "when": book too soon and plans
// may move; too late and it is gone. Most people over-book out of that fear (every sight, every
// meal) and then feel tied down. So the Book step (src/planstart.js) answers three things, with
// this trip's own dates:
//   - by when: each booking row gets a real date ("By 26 Apr") from the first day, a little
//     sooner in busy weeks (June to August, late December)
//   - when tickets open: famous sights that only sell a set time ahead get the day they open,
//     worked out from the day they sit on in the plan (Ghibli Museum on the 10th of the month
//     before, Colosseum 30 days ahead...). A set release hour shows in the phone's own time
//     ("Opens 9 Jun at 9 pm (10 am in Japan)"): from Toronto, Ghibli opens the evening before.
//   - trains: the day each line's seats go on sale, from data/moves.json (src/moveday.js, the
//     same as Ready to go's "Train seats" row).
//   - what can wait: the count of places that need no booking, and the things to sort on arrival,
//     plus how to keep bookings free to change.
// The same opening days show in Ready to go's "Book ahead" row (src/ready.js).
//
// Opening rules from the official pages (Dec 2026). Machu Picchu has no fixed release; the
// lead time is the usual advice for its busy months.
const BW_SHUTTLE = {
  on: { 2027: '2027-04-15' },
  rest: 2,
  tz: 'America/Edmonton',
  h: 8,
  where: 'Banff',
  src: 'https://parks.canada.ca/pn-np/ab/banff/visit/parkbus/louise',
};
const BW_TDR = {
  mo: 2,
  tz: 'Asia/Tokyo',
  h: 14,
  where: 'Japan',
  src: 'https://www.tokyodisneyresort.jp/en/ticket/index.html',
};
const BW_OPEN = {
  'tokyo-ghibli-museum': {
    m10: 1,
    tz: 'Asia/Tokyo',
    h: 10,
    where: 'Japan',
    src: 'https://ghibli-museum.jp/en/tickets/',
  },
  // The same date two months before, at 2 pm in Japan (src/parks.js). Universal's day is not fixed.
  'tokyo-disneyland': BW_TDR,
  'tokyo-disneysea': BW_TDR,
  'osaka-usj': { mo: 2, about: true, src: 'https://www.usj.co.jp/web/en/us/tickets' },
  'rome-colosseum-and-roman-forum': {
    d: 30,
    src: 'https://colosseo.it/en/visit/opening-times-and-tickets/',
  },
  'paris-eiffel-tower': {
    d: 60,
    src: 'https://www.toureiffel.paris/en/news/visit/all-our-tips-buying-ticket-visit-eiffel-tower',
  },
  // Each Tuesday releases the Monday-to-Sunday week six weeks later (10 Nov 2026 sold 21-27 Dec).
  'amsterdam-anne-frank-house': {
    tue: 41,
    tz: 'Europe/Amsterdam',
    h: 10,
    where: 'Amsterdam',
    src: 'https://www.annefrank.org/en/museum/tickets/',
  },
  // Parks Canada's shuttles, the only way up to Moraine Lake: four seats in ten go on sale on one
  // spring morning, the rest two days before each day at the same hour.
  'banff-lake-louise': BW_SHUTTLE,
  'banff-moraine-lake': BW_SHUTTLE,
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
// "26 Apr"; a day more than ~10 months off keeps its year ("14 Jan 2028"), or it reads as this one.
const bwFmt = (iso, today = tlToday()) =>
  dateGB(new Date(iso + 'T12:00:00Z'), {
    day: 'numeric',
    month: 'short',
    ...(Date.parse(iso) - Date.parse(today) > 300 * 864e5 ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });
// "9 pm", "10:30 am".
const bwClock = (d) => {
  const h = d.getHours(),
    m = d.getMinutes();
  return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`;
};
// The moment a timed release opens (h o'clock in the venue's zone), as ms.
function bwAt(x) {
  const guess = Date.parse(`${x.open}T${String(x.h).padStart(2, '0')}:00:00Z`);
  return typeof jlOffset === 'function' ? guess - jlOffset(x.tz, guess) * 60e3 : guess;
}
const bwIsOpen = (x, today = tlToday()) => (x.tz ? Date.now() >= bwAt(x) : x.open <= today);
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
    return { open: d.toISOString().slice(0, 10), tz: r.tz, h: r.h, where: r.where, src: r.src };
  }
  if (r.mo) {
    // No 31 April: then the first of May.
    const d = new Date(visit + 'T12:00:00Z');
    d.setUTCMonth(d.getUTCMonth() - r.mo);
    if (d.getUTCDate() !== Number(visit.slice(8))) d.setUTCDate(1);
    const { tz, h, where, about, src } = r;
    return { open: d.toISOString().slice(0, 10), tz, h, where, about, src };
  }
  if (r.d) return { open: bwDay(visit, -r.d), src: r.src };
  if (r.rest) {
    const { tz, h, where, src } = r,
      first = { open: r.on[visit.slice(0, 4)], tz, h, where, src };
    return first.open && !bwIsOpen(first)
      ? { ...first, more: `the rest ${bwFmt(bwDay(visit, -r.rest))}` }
      : { open: bwDay(visit, -r.rest), tz, h, where, src, rest: true };
  }
  if (r.tue) {
    // The Monday of the visit's week, less 41 days, is the Tuesday that sells it.
    const v = new Date(visit + 'T12:00:00Z');
    v.setUTCDate(v.getUTCDate() - ((v.getUTCDay() + 6) % 7) - r.tue);
    return { open: v.toISOString().slice(0, 10), tz: r.tz, h: r.h, where: r.where, src: r.src };
  }
  const lead = r.peak.includes(+visit.slice(5, 7)) ? r.lead : r.off;
  return { by: bwDay(visit, -lead), src: r.src };
}

// The first day this trip rides a train in Japan, if it does, for a line moves.json lacks.
function bwJapanTrain() {
  if (!S.startDate) return '';
  let i = 0;
  for (const d of rdDayList()) {
    if (
      d.to &&
      d.city.country === 'Japan' &&
      /train|rail|shinkansen/i.test(d.leg?.mode || '') &&
      !(typeof tvLeg === 'function' && tvLeg(d.city, d.to))
    )
      return bwDay(S.startDate, i);
    i++;
  }
  return '';
}

// The day to have flights or stays booked by, or ''.
function bwBy(id) {
  if (!S.startDate) return '';
  const busy = bwBusy(S.startDate),
    land = gwLand() !== null,
    // Camps in a safari park have a few tents each, and fill up long before a hotel does.
    camp = S.trip.some((id) => C[id]?.safari),
    lead = {
      'rd-flights': land ? (busy ? 45 : 28) : busy ? 100 : 75,
      'rd-stays': camp ? (busy ? 270 : 180) : busy ? 75 : 45,
    }[id];
  return lead ? bwDay(S.startDate, -lead) : '';
}

// A short dated line for a booking row of the Book step, or '' to keep the plain one.
function bwWhen(id) {
  if (!S.startDate) return '';
  const today = tlToday(),
    busy = bwBusy(S.startDate),
    by = bwBy(id);
  // Days to go, not months: the order is what helps (lmBook, src/soon.js).
  if (by && lmClose()) return '';
  if (by)
    return today >= by ? 'Now is a good time' : `By ${bwFmt(by)}${busy ? ' · busy season' : ''}`;
  if (id === 'pl-trains') {
    // Each line's own sale day (Smart EX a year ahead, Eurostar ~10 months, Japan's JR a month).
    const row = typeof tvReadyRow === 'function' && tvReadyRow();
    if (row) return /^(\d+) of \1 open/.test(row.short) ? 'Open to book now' : row.short;
    const t = bwJapanTrain();
    if (!t) {
      // Every ride is a known line with no seats to book (Kyoto to Osaka): say so.
      const rides = rdDayList().filter((d) => d.to);
      return rides.length &&
        typeof tvLeg === 'function' &&
        rides.every((d) => tvLeg(d.city, d.to)?.seat === 'free')
        ? 'No seats to book'
        : '';
    }
    // JR: the same day a month before (31 Mar sells from 1 Mar).
    const open = typeof tvMonthBefore === 'function' ? tvMonthBefore(t) : bwDay(t, -30);
    return today >= open ? 'Seats are open' : `Seats open ${bwFmt(open)}`;
  }
  if (id === 'rd-book') {
    const opens = bwTickets().filter((x) => x.open && !bwIsOpen(x, today));
    const x = opens[0];
    return x ? `First opens ${bwFmt(x.tz ? tlToday(new Date(bwAt(x))) : x.open, today)}` : '';
  }
  return '';
}

// On the trip: seats still to get that go on sale today or tomorrow, at their hour.
function bwTodayHtml(today) {
  const list = bwTickets().filter(
    (x) =>
      x.rest &&
      x.visit > today &&
      x.open <= bwDay(today, 1) &&
      !tkList().some((t) => t.place === x.id),
  );
  if (!list.length) return '';
  const x = list[0],
    on = x.open > today ? 'tomorrow' : bwIsOpen(x) ? 'now' : 'today';
  return `<div class="hi-todaybox"><button type="button" class="rd-line hi-today" data-action="place" data-id="${x.id}">${icon('ticket')}<span><b>${esc(x.name)} seats open ${on === 'now' ? 'now' : `${on} at ${bwClock(new Date(bwAt(x)))}`}</b><small>For ${esc(bwFmt(x.visit))}. Be ready on the hour, they go fast</small></span></button></div>`;
}

// Must-book places of the plan with a known opening day, soonest first.
function bwTickets() {
  const days = bwPlaceDays(),
    out = [];
  for (const [id, visit] of days) {
    if (!P[id] || !tkToBook([P[id]]).length) continue;
    const o = bwOpens(id, visit);
    if (o) out.push({ id, name: P[id].name, visit, ...o });
  }
  return out.sort((a, b) => (a.open || a.by).localeCompare(b.open || b.by));
}

// "Opens 14 Apr" / "Opens 9 Jun at 9 pm (10 am in Japan)" / "Open now" / "Book by 3 Apr".
// A set hour shows in the phone's own time, so the day can be the evening before.
function bwTicketLine(x, today = tlToday()) {
  if (x.by) return today >= x.by ? 'Book now' : `Book by ${bwFmt(x.by, today)}`;
  if (bwIsOpen(x, today)) return 'Open now';
  if (!x.tz) return `${x.about ? 'Open about' : 'Opens'} ${bwFmt(x.open, today)}`;
  const at = new Date(bwAt(x)),
    day = tlToday(at),
    there = `${x.h % 12 || 12} ${x.h < 12 ? 'am' : 'pm'}`,
    here = bwClock(at);
  return `${x.rest ? 'More seats' : 'Opens'} ${day === today ? 'today' : bwFmt(day, today)} at ${here}${here === there && day === x.open ? '' : ` (${there} in ${x.where})`}${x.more ? `, ${x.more}` : ''}`;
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
    train = rdDayList().some(
      (d) => d.to && d.city.country === 'Japan' && /train|rail|shinkansen/i.test(d.leg?.mode || ''),
    ),
    places = rdDayList().flatMap((d) => d.items || []),
    free = places.filter((p) => !rdMust(p) && p.reservation !== 'Recommended').length,
    // Bought inside a week, US flights have no free day to change your mind.
    us =
      gwLand() === null &&
      !(lmLeft() < 7 && lmLeft() !== null) &&
      S.trip.some((id) => C[id]?.country === 'United States');
  const calm = [
    [
      'moon',
      'Stays',
      lmClose()
        ? 'Free cancellation often ends a few days before. Read the date first.'
        : 'Pick free cancellation. Book early, change later.',
    ],
    gwLand() === null && [
      'plane',
      'Flights',
      'The cheapest fares rarely allow changes. If dates may move, pay a little for one that does.',
    ],
    us && [
      'clock',
      '24 hours',
      'Flights to or from the US, bought from the airline 7+ days ahead, can be cancelled free within a day.',
    ],
    train && [
      'train',
      'Japan trains',
      'Seats rarely sell out outside big holidays. No need to book early.',
    ],
  ].filter(Boolean);
  const later = [
    ['food', 'Most meals'],
    ['card', 'Transit card'],
    ['taxi', 'Rides in town'],
    ['bag', 'Shopping'],
  ];
  return `${tickets.length ? `<p class="bw-h">${icon('calendar')}Tickets open on a set day</p>${bwTicketList(tickets)}` : ''}${tpRealHtml(
    // A place just named above has its own way to the real tickets there.
    tkToBook(places).filter((p) => !tickets.some((t) => t.id === p.id)),
  )}${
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
