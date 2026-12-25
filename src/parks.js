// A day at a theme park. For four friends at Tokyo DisneySea or Universal Studios Japan the ride is
// the easy part: the trouble is tickets that open two months ahead in the middle of the night, gates
// that open before they say, an app that sells its best things only once you are in, the heat, losing
// each other, and the last train. So a park day is a day of its own, walked hour by hour.
//
//   - Facts per park are in data/parks.json, with the page each was read on. In every build:
//     COSTS.parks, city -> park -> ticket price; the rest comes on the place as `p.fw`.
//   - A park takes one day and leaves the others alone (fwPut); it is never in a plan by itself where
//     `auto` is false. What a plan does with it is in src/app/06-trip.js.
//   - fwSteps: the day's hours. Next up (src/nextup.js) walks them; Today shows what follows.
//   - The sheet with the days to pick from and what to book is src/parksheet.js.
// The scenes are ours: no park's castle, characters or signs.

const fwDayOf = (c, id) => {
  const n = citySchedule(c).bins.findIndex((b) => b.items.some((p) => p.id === id)) + 1;
  return n && S.trip.includes(c.id)
    ? { n, date: S.startDate ? tpShift(tkFirstDay(c.id), n - 1) : '' }
    : null;
};
// The park among a day's stops.
const fwIn = (items) => (items || []).find((p) => fwIs(p) && p.fw) || null;
const fwGate = (p) => p.fw.open - p.fw.early;
// The same place asks for less with little ones: home before the evening.
const fwOut = (p) => (kdNaps() ? 1080 : Math.min(p.fw.close, 1320));

// The day, hour by hour: [{ id, at, ico, t, sub }], in minutes after midnight. `hot` in the months
// where noon is no time to stand in line.
function fwSteps(p, date) {
  const k = p.fw,
    c = C[p.cityId],
    hot = Boolean(date && c.climate?.hi[Number(date.slice(5, 7)) - 1] >= 30),
    out = fwOut(p),
    late = out > 1140;
  return [
    { id: 'gate', at: fwGate(p), ico: 'ticket', t: 'At the gates', sub: 'Before they open' },
    k.in && { id: 'in', at: k.open - 50, ico: 'phone', t: k.in, sub: 'Free, one a day' },
    {
      id: 'first',
      at: k.in ? k.open - 30 : k.open,
      ico: 'fair',
      t: kdNaps() ? 'A gentle ride, lines are short' : 'One big ride, lines are short',
      sub: kdNaps() ? '' : k.first,
    },
    { id: 'lunch', at: 660, ico: 'food', t: 'Lunch early', sub: 'Before the noon rush' },
    {
      id: 'rest',
      at: 750,
      ico: hot ? 'thermo' : 'moon',
      t: hot ? 'Indoors through the heat' : 'Slow hours',
      sub: k.rest,
    },
    S.people > 1 && { id: 'meet', at: 930, ico: 'friends', t: 'All meet', sub: k.meet },
    late && { id: 'eve', at: 1020, ico: 'fair', t: 'Rides again', sub: k.eve },
    late && {
      id: 'light',
      at: out - 75,
      ico: 'star',
      t: 'Lights on',
      sub: 'Leave a little before the end',
    },
    { id: 'home', at: out - 15, ico: 'train', t: 'Head home', sub: fwHomeWords(k) },
  ].filter(Boolean);
}
// "JR Keiyo Line from Maihama. Last train about 12:22 am"
const fwLast = (k) =>
  k.home?.last ? `last train about ${lvClock(nuMins(k.home.last))}`.replace(/ (am|pm)/, ' $1') : '';
const fwHomeWords = (k) =>
  [k.home?.by, fwLast(k)].filter(Boolean).join('. ').replace(/\. l/, '. L');

// Next up on a park day: the gates first, then the step you are at, then the way back.
function fwNext(items, events, mins, done, from, here, today) {
  const p = fwIn(items);
  if (!p) return null;
  const steps = fwSteps(p, today),
    key = (s) => `fw-${s.id}-${today}`,
    // Ticked as visited: the day there is over, whatever the clock says.
    off = S.visited.includes(p.id) && mins > p.fw.open + 60,
    s = off
      ? steps.at(-1)
      : steps.find((x, i) => mins < (steps[i + 1]?.at ?? 1440) && !done.includes(key(x)));
  if (!s || done.includes(key(s))) return null;
  const pass = tkList().find((t) => t.place === p.id && (!t.day || t.day === today))?.id,
    base = { id: key(s), fw: p.id, pass };
  if (s.id === 'gate') {
    const by = nuBy(s.at, from, nuPoint(p), here);
    return {
      ...base,
      title: p.name,
      ico: 'fair',
      go: nuPoint(p),
      about: s.at,
      ...(by != null && { leave: nuFive(by) }),
      gates: true,
      way: `At the gates by ${lvClock(s.at)}`,
    };
  }
  if (s.id === 'home') {
    const stay = S.stays[here.id];
    return {
      ...base,
      title: `Back to ${stay?.label || 'your stay'}`,
      ico: 'moon',
      go: nuPoint(stay),
      way: s.sub || (nuPoint(stay) ? mvLegWords(mvLeg(p, stay, here)) : ''),
      quiet: true,
    };
  }
  return { ...base, title: s.t, ico: s.ico, way: s.sub, inside: true, begun: true };
}

// ---------------------------------------------------------------- how it looks
// Our fairground: the wheel turns, the cars run, the sun crosses; after dark the bulbs come on and
// there is something in the sky. 'sea' stands on a quay, 'coaster' has the bigger hills.
function fwPic(look, mins = 660) {
  const night = mins >= 1110 || mins < 330,
    x = Math.round(30 + Math.max(0, Math.min(1, (mins - 360) / 750)) * 270),
    y = Math.round(20 + Math.abs((mins - 735) / 375) ** 2 * 16),
    cab = Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI) / 4,
        cx = (Math.cos(a) * 33).toFixed(1),
        cy = (Math.sin(a) * 33).toFixed(1);
      return `<circle class="fw-cab c${i % 3}" cx="${cx}" cy="${cy}" r="4.6"/>`;
    }).join(''),
    spokes = [0, 45, 90, 135].map((a) => `<path d="M-33 0H33" transform="rotate(${a})"/>`).join(''),
    wheel = (cx, cy, s = 1) =>
      `<g transform="translate(${cx} ${cy}) scale(${s})"><path class="fw-leg" d="M0 0-17 44M0 0l17 44"/><g class="fw-turn"><g class="fw-rim"><circle r="33"/><circle r="25"/>${spokes}</g>${cab}</g><circle class="fw-hub" r="4"/></g>`,
    track =
      look === 'sea'
        ? ''
        : look === 'coaster'
          ? 'M2 104C24 104 30 34 52 34s26 60 46 60 20-42 40-42 18 44 40 44'
          : 'M2 104c20 0 26-44 46-44s24 36 44 36 20-26 38-26 18 30 38 30',
    ties =
      look === 'coaster'
        ? 'M26 74v40M38 44v70M52 34v80M66 46v68M80 80v34M124 62v52M138 52v62M152 64v50'
        : 'M28 78v36M48 60v54M68 76v38M116 78v36M130 70v44M144 80v34',
    tent = (tx, s) =>
      `<g transform="translate(${tx} ${114 - 40 * s}) scale(${s})"><path class="fw-tent" d="M0 18 26 0l26 18v4H0z"/><path class="fw-stripe" d="M10 11 26 0l-6 22h-9zM42 11 26 0l6 22h9z"/><path class="fw-wall" d="M4 22h44v18H4z"/><path class="fw-door" d="M21 40V28a5 5 0 0 1 10 0v12z"/><path class="fw-pole" d="M26 0v-8"/><path class="fw-flag" d="M26-8l9 3-9 3z"/></g>`,
    bulbs = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      return `<circle cx="${(8 + t * 314).toFixed(0)}" cy="${(8 + Math.sin((t * 3 * Math.PI) % Math.PI) * 9).toFixed(1)}" r="2.2"/>`;
    }).join(''),
    burst = (bx, by, r, i) =>
      `<g class="fw-burst b${i}" transform="translate(${bx} ${by})">${Array.from({ length: 8 }, (_, n) => `<path d="M0-${r * 0.35}V-${r}" transform="rotate(${n * 45})"/>`).join('')}</g>`,
    sea = `<path class="fw-land" d="M0 96h330v24H0z"/><path class="fw-water" d="M0 102q10-5 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0v18H0z"/><path class="fw-water w2" d="M0 110q12-5 24 0t24 0 24 0 24 0 24 0 24 0 24 0v10H0z"/><g class="fw-boat"><path class="fw-hull" d="M34 92h50l-8 12H42z"/><path class="fw-pole" d="M58 92V50"/><path class="fw-sail" d="M61 54c16 8 20 22 20 34H61z"/><path class="fw-sail s2" d="M55 60 38 88h17z"/></g><path class="fw-tower" d="m124 96 4-46h12l4 46z"/><path class="fw-band" d="m126.5 68 .9-10h13.2l.9 10zM125 86l.8-9h16.4l.8 9z"/><path class="fw-lamp" d="M129 50v-9h10v9z"/><path class="fw-cap" d="m126 41 8-8 8 8z"/>`;
  return `<svg class="fw-pic${night ? ' night' : ''}" viewBox="0 0 330 120" aria-hidden="true" focusable="false">${
    night
      ? `<g class="fw-stars"><circle cx="24" cy="34" r="1.3"/><circle cx="88" cy="22" r="1.3"/><circle cx="160" cy="38" r="1.3"/><circle cx="300" cy="30" r="1.3"/><circle cx="318" cy="58" r="1.3"/></g>${burst(108, 34, 17, 0)}${burst(178, 27, 13, 1)}`
      : `<circle class="fw-sun" cx="${x}" cy="${y}" r="9"/>`
  }<path class="fw-far" d="M0 92c40-22 74-8 108-20s66-14 104 2 78 4 118 14v32H0z"/>${
    look === 'sea'
      ? `${sea}${wheel(238, 66, 0.95)}${tent(276, 0.8)}`
      : `<path class="fw-land" d="M0 112h330v8H0z"/><path class="fw-tie" d="${ties}"/><path class="fw-track" d="${track}"/><g class="fw-cars ${look}"><rect x="-13" y="-8" width="11" height="7" rx="2.5"/><rect x="0" y="-8" width="11" height="7" rx="2.5"/></g>${wheel(226, 68)}${tent(270, 1)}`
  }<g class="fw-bulbs"><path d="M8 8q52 18 105 0t105 0 105 0"/>${bulbs}</g></svg>`;
}

// ---------------------------------------------------------------- what it costs, and when to buy
// Tickets for a visit: "Opens 10 May at 1 am (2 pm in Japan)", or '' where no day is known.
const fwOpens = (p, date) => (date && bwOpens(p.id, date)) || null;
const fwSpan = ([a, b], cur, from) =>
  a === b
    ? `${from ? 'from ' : ''}${priceFmt(a, cur)}`
    : `${priceFmt(a, cur)} to ${priceFmt(b, cur)}`;
// On the place's own page: the ticket, and the way to a day.
function fwPlaceHtml(p) {
  if (!fwIs(p) || !p.fw) return '';
  const on = fwDayOf(C[p.cityId], p.id),
    o = on && fwOpens(p, on.date),
    sub = o
      ? `Tickets ${bwTicketLine(o).replace(/^Opens?/, 'open')}`
      : on
        ? dyWords(p.cityId, on.n)
        : BW_OPEN[p.id]
          ? 'Tickets open two months before'
          : 'Dearer on weekends and holidays';
  return `<button type="button" class="fw-card" data-action="fw-open" data-id="${p.id}">${fwPic(p.fw.look)}<span class="fw-card-t"><b>${on ? 'Your day here' : 'Plan a day here'}</b><small>${esc(sub)}</small></span>${icon('arrow')}</button>`;
}
// In the day's card on the Trip page.
function fwDayHtml(day) {
  const p = fwIn(day.items);
  if (!p) return '';
  return `<button type="button" class="kd-pace bz-pace" data-action="fw-open" data-id="${p.id}">${icon('fair')}<span><b>At the gates by ${esc(lvClock(fwGate(p)))}</b></span><small>Hour by hour</small></button>`;
}

// ---------------------------------------------------------------- Today
const fwRow = (s) =>
  `<li>${icon(s.ico)}<time>${esc(lvClock(s.at))}</time><span><b>${esc(s.t)}</b>${s.sub ? `<small>${esc(s.sub)}</small>` : ''}</span></li>`;
// The park as it is at this hour, and what comes after the line in Next up.
function fwTodayHtml(d, date) {
  const p = fwIn(d.items),
    mins = nuMins(tlNow());
  if (!p) return '';
  const next = fwSteps(p, date)
    .filter((s) => s.at > mins)
    .slice(0, 3);
  return `<section class="fw-today" aria-label="A day at ${esc(p.name)}">${fwPic(p.fw.look, mins)}${next.length ? `<ol class="fw-steps">${next.map(fwRow).join('')}</ol>` : ''}<button type="button" class="btn light small" data-action="fw-open" data-id="${p.id}">${icon('fair')} The whole day</button></section>`;
}
// The evening before: charge the phone, and in the stormy months the way to another date.
function fwEveHtml(next, date) {
  const p = fwIn(next?.items);
  if (!p) return '';
  const k = p.fw,
    storm = wxMonth(C[p.cityId], Number(date.slice(5, 7))).storm && k.move;
  return `<div class="rd-line fw-eve">${icon(storm ? 'storm' : 'phone')}<span><b>${esc(k.app)}</b><small>${storm ? 'Storm coming? You may be able to change the date. ' : 'Charge it tonight.'}</small>${storm ? external(k.move, 'How to change it ↗') : ''}</span></div>`;
}

// ---------------------------------------------------------------- bring, meet
const FW_BRING = [
  ['battery', 'phone', 'Phone charged, and a battery'],
  ['bottle', 'cup', 'Water bottle'],
];
// The meeting point and its hour, ready in "Split up, meet again" (src/groupease.js).
function fwMeetSpot() {
  const dates = rdDates(),
    d = dates && rdDayList()[tpDays(dates.first, dates.today)],
    p = d && !d.to && fwIn(d.items);
  if (!p) return null;
  const mins = nuMins(tlNow());
  return {
    time: mtClock(
      [930, 1140, fwOut(p) - 15].find((m) => m > mins + 20) ?? Math.min(mins + 60, 1439),
    ),
    spot: { key: 'fair', label: p.fw.meet, ic: 'fair' },
  };
}

// ---------------------------------------------------------------- onto a day
// A park is the whole day: it takes that day's place and the other days fill themselves again.
// Days you set by hand, and the group's, stay as they are but for this one.
function fwPut(id, n) {
  const c = C[P[id].cityId],
    was = { set: S.agreed[c.id], saved: [...S.saved] },
    days = Object.values(was.set || {}),
    loose = !dyShared() && days.every((l) => l.every(([x]) => fwIs(P[x])));
  if (!saved(id)) S.saved.push(id);
  if (loose) {
    S.agreed[c.id] = {
      ...Object.fromEntries(
        Object.entries(was.set || {}).filter(([, l]) => !l.some(([x]) => x === id)),
      ),
      [n]: [[id, '']],
    };
    persist();
    dyRedraw();
  } else {
    was.set = structuredClone(was.set || {});
    persist();
    dySet(c.id, n, [[id, '']]);
  }
  plChanged(S.with);
  toast(`${P[id].name} is on ${dyWords(c.id, n)}.`, {
    label: 'Undo',
    run: () => fwBack(c.id, was),
  });
}
function fwBack(city, was) {
  const trip = dyShared(),
    days = new Set([...Object.keys(S.agreed[city] || {}), ...Object.keys(was.set || {})]);
  if (was.set && Object.keys(was.set).length) S.agreed[city] = was.set;
  else if (!trip) delete S.agreed[city];
  S.saved = was.saved;
  persist();
  if (trip) dyQueue(trip, city, [...days].map(Number));
  dyRedraw();
  plChanged(S.with);
}
function fwOff(id) {
  const c = C[P[id].cityId],
    was = { set: S.agreed[c.id] && structuredClone(S.agreed[c.id]), saved: [...S.saved] },
    set = S.agreed[c.id] || {},
    loose = !dyShared() && Object.values(set).every((l) => l.every(([x]) => fwIs(P[x])));
  S.saved = S.saved.filter((x) => x !== id);
  for (const [n, l] of Object.entries(set)) {
    if (!l.some(([x]) => x === id)) continue;
    if (loose) delete set[n];
    else
      dySet(
        c.id,
        Number(n),
        l.filter(([x]) => x !== id),
      );
  }
  if (loose && !Object.keys(set).length) delete S.agreed[c.id];
  persist();
  dyRedraw();
  plChanged(S.with);
  toast(`${P[id].name} is off your days.`, { label: 'Undo', run: () => fwBack(c.id, was) });
}
