// Travel days between two cities, made calm. Moving day worries are small but stack up: when to
// check out, what to do with the bags, which train, whether to book a seat, the big-suitcase
// rule, and the empty hours before the next stay lets you in. So a travel day carries one road:
//   check out -> leave the stay -> the train -> there -> check in
// with the train time kept on this phone (the road fills in clock times from it), a few tiles
// (seats and when they open, big bags, the fare, the side with the view), and a fold for the
// bags: keep them at the stay, a station locker, send them ahead, or the arrival city's
// same-day service.
//   - the day plan's travel day folds it under its one line
//   - Today on a travel day opens it; the day before says "send big bags today?" where that works
//   - Ready to go has a "Train seats" row with the day each booking opens
//
// Data: data/moves.json {checked, kits{country:{out, in, keep, locker?, lockerNote?, send?, big?,
// bigUrl?, rise?}}, cities{id:{drop, url}}, legs{"a|b":{by, line, at{id:station}, min[a,b],
// cost?[a,b], cur? (cost's money when not the first city's), seat book|both|free,
// opens? ex|month|bus|{months, about?, at?}|{text}, gate? (minutes early: Eurostar passports, Spain's
// bag X-ray), big?, view?{toId:words}, tip?, rule? (bag rules of this line, over the kit's), url}}}. Kits may carry rule (bag rules line) and
// send.days (days until sent bags arrive; the day-before nudge is for next-day services only),
// attached by build.mjs as c.moves (by the other city's id), c.moveKit and c.moveDrop
// (CITY_DETAIL, so the trip's offline copy keeps them).

const TV_KIT = {
  out: 11,
  in: 15,
  keep: 'Most stays keep bags before check-in and after check-out',
};
const TV_ICON = {
  shinkansen: 'train',
  train: 'train',
  bus: 'bus',
  ferry: 'ship',
  ship: 'ship',
  flight: 'plane',
  car: 'car',
  van: 'bus',
};
// What the ride is called on the road: "My bus", "A boat around 11 am"; a line that is a bus or a
// train (Tokyo to Kawaguchiko) is a ride.
const tvNoun = (l) =>
  !l
    ? 'train'
    : /bus/i.test(l.line) && /train|shinkansen|hikari|nozomi/i.test(l.line)
      ? 'ride'
      : l.by === 'flight'
        ? 'flight'
        : l.by === 'bus'
          ? 'bus'
          : l.by === 'ferry'
            ? 'boat'
            : 'train';
// A ride from the stay to the station, and a little spare, before the train.
const TV_TO_STATION = 30,
  TV_SPARE = 15;
// Tokaido and Sanyo Nozomi fares go up for tickets bought from this day (JR Central and JR West,
// 16 Oct 2026); the unreserved fares stay as they are.
const TV_RISE = ['2027-07-01', 'Nozomi fares go up for tickets bought from 1 Jul 2027'];

// A price range keeps its two ends together: "¥400–1,000" never breaks at the dash.
const tvNb = (s) => String(s).replace(/(\S)–(\S)/g, '$1\u2060–\u2060$2');
// Check-in and check-out hours come with the country's room card (src/room.js) where no kit is kept.
const tvKit = (c) => {
  if (c?.moveKit) return c.moveKit;
  const r = c && rmInfo(c);
  return r ? { ...TV_KIT, out: r.out, in: r.in } : TV_KIT;
};
// Flights have their own help (Airport steps, Getting in), so a move by air with no stored facts
// keeps its one line.
const tvShow = (a, b) =>
  Boolean(tvLeg(a, b)) || !/flight|plane|connections|via/i.test(leg(a, b).mode);
const tvLeg = (a, b) =>
  czHop(a, b) || (a?.moves?.[b?.id]?.van && !vnBoth(a, b))
    ? null
    : (a && b && nightRide(a, b)?.pick && a.nights?.[b.id]) || a?.moves?.[b.id] || null;
// A leg with published sailings (src/boats.js), the boats of one day, and how long yours is at sea.
const btLeg = (a, b) => {
  const l = tvLeg(a, b);
  return l?.sail?.[a.id] ? l : null;
};
// The boats of one day, earliest first.
function btSails(a, b, date) {
  const wd = date ? new Date(date + 'T12:00:00Z').getUTCDay() : 0;
  return !date
    ? []
    : (btLeg(a, b)?.sail[a.id] || []).filter(
        (s) => s[3] <= date && date <= s[4] && (!s[5] || s[5].includes(wd)),
      );
}
// How long the boat you take is at sea, or null when it is none we know.
const btMins = (a, b, date, at) =>
  (at != null && btSails(a, b, date).find((s) => nuMins(s[0]) === at)?.[1]) || null;
// Where no facts are stored for a move, what it goes by, from the cities' own connections.
function tvBy(a, b) {
  if (czHop(a, b)) return 'ship';
  const l = tvLeg(a, b);
  if (l) return l.by;
  const { mode, known } = leg(a, b);
  if (/flight|plane/i.test(mode)) return 'flight';
  // Where visitors don't drive themselves (Vietnam, India), the car comes with a driver.
  if (/^(car|drive|road)\b/i.test(mode)) return tvHired(a, b) ? 'van' : 'car';
  if (/ferry|boat/i.test(mode)) return 'ferry';
  if (/4x4/i.test(mode)) return 'van';
  if (/bus|shuttle|overland/i.test(mode) && (known || mode === 'Bus')) return 'bus';
  // Nothing stored, and both ends are places you need a car for: a road trip.
  return !known && a.country === b.country && dvCar(a) === 2 && dvCar(b) === 2 ? 'car' : 'train';
}
const tvHired = (a, b) => Boolean(a.drive?.hire || b.drive?.hire);
const tvDrive = (a, b) => tvBy(a, b) === 'car';
// The move in a few words: our own connection's ("Shinkansen" says more than "Nozomi"), or the
// stored line where there is none, or where it only says "Car" and a van is how people go.
const tvMode = (a, b) => {
  const { mode, night } = leg(a, b),
    line = tvLeg(a, b)?.line;
  if (!night && line && (!legKnown(a, b) || /^(car|road)$/i.test(mode))) return line;
  return tvBy(a, b) === 'van' && !/4x4/i.test(mode) ? 'Van or driver' : mode;
};
// Where the ride leaves from, and how early to be there when nothing better is known: boats board
// before they go.
const tvPlace = (a, b) =>
  ({
    ferry: 'the pier',
    flight: /airstrip/.test(tvLeg(a, b)?.at?.[a.id]) ? 'the airstrip' : 'the airport',
  })[tvBy(a, b)] || 'the station';
// One number for a move, or one for each end (an airstrip in a park asks less than an airport).
const tvEnd = (x, a) => (typeof x === 'object' ? x?.[a.id] : x);
// Where its times are published: one page, or one for each way.
const tvUrl = (a, b) => tvEnd(tvLeg(a, b)?.url, a);
// From the stay to where the ride leaves.
const tvRide = (a, b) => tvEnd(tvLeg(a, b)?.ride, a) || TV_TO_STATION;
// A flight kept with the travel days (small planes to a safari camp): its time is the day's own.
const tvFlies = (a, b) => tvLeg(a, b)?.by === 'flight';
const tvGate = (a, b) =>
  Math.max(
    tvEnd(tvLeg(a, b)?.gate, a) || (tvBy(a, b) === 'ferry' ? 30 : TV_SPARE),
    // Help onto the train with a wheelchair starts earlier than the gate shuts (src/chair.js).
    (S.chair && CHAIR.trains[`${a.id}>${b.id}`]?.gate) || 0,
  );
const tvIcon = (a, b) =>
  tvDrive(a, b) && vnBoth(a, b) ? 'camper' : TV_ICON[tvBy(a, b)] || 'train';
const tvWord = (a, b) =>
  nightRide(a, b)
    ? nightRide(a, b).line.split(',')[0].toLowerCase()
    : tvLeg(a, b)
      ? tvNoun(tvLeg(a, b))
      : { flight: 'flight', car: 'drive', ferry: 'boat', bus: 'bus', van: 'ride' }[tvBy(a, b)] ||
        'train';
const tvTimeKey = (d, a, b) => `tr-train:${d || ''}:${a.id}>${b.id}`;

// "12 Jun", from YYYY-MM-DD.
function tvDay(iso) {
  return dateGB(new Date(iso + 'T12:00:00Z'), {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}
// The same day a month earlier; a day the month before lacks (31 May -> 31 Apr) opens on the 1st.
function tvMonthBefore(iso) {
  const [y, m, d] = iso.split('-').map(Number),
    py = m === 1 ? y - 1 : y,
    pm = m === 1 ? 12 : m - 1,
    last = new Date(Date.UTC(py, pm, 0)).getUTCDate();
  if (d > last) return `${y}-${String(m).padStart(2, '0')}-01`;
  return `${py}-${String(pm).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
const tvYearBefore = (iso) => `${+iso.slice(0, 4) - 1}${iso.slice(4)}`;

// When the seats for a move go on sale: { now, short, more }.
function tvOpens(l, date) {
  const today = tlToday();
  if (!l.opens || l.seat === 'free') return null;
  // On the day itself (or after), only the ways to get a seat are left.
  if (date && date <= today)
    return {
      now: false,
      short: l.by === 'flight' ? 'Your camp or the airline' : 'At the station or app',
      more: '',
    };
  // Other operators: "about 4 months ahead", "2 months ahead at 7 am", or a few words.
  if (typeof l.opens === 'object') {
    const o = l.opens;
    if (o.text) return { now: false, short: o.text, more: '' };
    let from = date;
    for (let i = 0; from && i < o.months; i++) from = tvMonthBefore(from);
    const when = `${o.about ? 'About ' : ''}${o.months} month${o.months > 1 ? 's' : ''} ahead`;
    return {
      now: Boolean(from && from <= today),
      short: from
        ? from <= today
          ? 'Open now'
          : `From ${o.about ? 'about ' : ''}${tvDay(from)}`
        : when,
      more: [from ? when : '', o.at ? `Sales open ${o.at}` : ''].filter(Boolean).join(' · '),
    };
  }
  if (l.opens === 'bus')
    return {
      now: date ? tvMonthBefore(date) <= today : false,
      short: date && tvMonthBefore(date) <= today ? 'Open now' : 'About a month before',
      more: date ? `From about ${tvDay(tvMonthBefore(date))}` : '',
    };
  const month = date && tvMonthBefore(date);
  if (l.opens === 'month')
    return {
      now: Boolean(month && month <= today),
      short: month
        ? month <= today
          ? 'Open now'
          : `From ${tvDay(month)}, 10 am`
        : 'A month before, 10 am',
      more: '',
    };
  // Smart EX sells a year ahead (seats set a month before); station counters a month before.
  const year = date && tvYearBefore(date);
  return {
    now: Boolean(year && year <= today),
    short: year
      ? year <= today
        ? 'Open now on Smart EX'
        : `Smart EX from ${tvDay(year)}`
      : 'Smart EX, up to a year ahead',
    more: month ? `Stations from ${tvDay(month)}` : 'Stations a month before',
  };
}

// Minutes the clock moves from a to b on that day (0 in the same zone, or unknown).
function tvShift(a, b, date) {
  if (!a.tz || !b.tz || a.tz === b.tz || typeof jlOffset !== 'function') return 0;
  const ms = Date.parse((date || tlToday()) + 'T12:00:00Z');
  return jlOffset(b.tz, ms) - jlOffset(a.tz, ms);
}
const tvClockWords = (shift) =>
  `${durationLabel(Math.abs(shift))} ${shift > 0 ? 'ahead' : 'behind'}`;
// The train time kept for this move, as minutes after midnight, or null.
function tvTrainAt(date, a, b) {
  // Typed here, else your own ticket, else the group's booking for the day.
  const m = (
    lvGet(tvTimeKey(date, a, b)) ||
    tkAt(tvFlies(a, b) ? 'flight' : 'train', date) ||
    dyBookedAt(tvFlies(a, b) ? 'flight' : 'train', date)
  ).match(/^(\d{1,2}):(\d{2})$/);
  return m ? +m[1] * 60 + +m[2] : null;
}

// The road for the day: clock times once the train time is known, else a good time to aim for.
// Each step is one line; what it needs opens under it, one step at a time: the bags at check-out,
// the way through a big station, seats and fare on the ride, the door code at check-in.
function tvRoadHtml(a, b, date, today = false) {
  const l = tvLeg(a, b),
    k = tvKit(a),
    kin = tvKit(b),
    at0 = tvDrive(a, b) ? null : tvTrainAt(date, a, b),
    sea = btMins(a, b, date, at0),
    minutes = sea
      ? [sea, sea]
      : l
        ? // With the drive on the other side, each way has its own length.
          l.cars
          ? Array(2).fill(l.sail[a.id][0][1])
          : l.min
        : leg(a, b).minutes
          ? [leg(a, b).minutes, leg(a, b).minutes]
          : null,
    car = tvDrive(a, b),
    at = at0,
    by = tvBy(a, b),
    night = leg(a, b).night,
    what = (!night && l?.line) || tvMode(a, b),
    from = l?.at?.[a.id],
    to = l?.at?.[b.id];
  // Crossing a time zone (Paris to London): the arrival in the new city's own clock.
  const shift = tvShift(a, b, date),
    there = at != null && minutes ? at + minutes[1] + shift : null,
    gap = there != null && !night ? kin.in * 60 - there - TV_TO_STATION : null,
    left = night && today ? tvLeftHtml(citySchedule(a)) : '';
  const leave = at == null ? null : Math.floor((at - tvRide(a, b) - tvGate(a, b)) / 5) * 5,
    // Where in the day you are, once the time is known.
    m = new Date().getHours() * 60 + new Date().getMinutes(),
    now =
      !today || there == null || shift
        ? -1
        : m < leave - 60
          ? night && m >= k.out * 60
            ? 1
            : 0
          : m < at
            ? night
              ? 2
              : 1
            : m < there
              ? night
                ? 3
                : 2
              : 4;
  // In a camper van: the campsite, not check-in (src/vancard.js).
  const van = vnBoth(a, b);
  if (van && car) return vnRoadHtml(a, b, date, today);
  const scenic = roDrive(a, b);
  const stops = [
    [
      'key',
      van ? 'Leave the campsite' : 'Check out',
      van
        ? 'Gas bottles off before you board'
        : scenic
          ? `Set off by ${lvClock(roLeave(scenic))} for the stops`
          : leave != null && !night && leave < 480
            ? 'Pay the evening before; ask for breakfast to go'
            : `By ${leave != null && !night && leave < k.out * 60 ? lvClock(leave) : rmHour(k.out)}${car ? '' : ' · the desk keeps your bags'}`,
      car ? tvCarBags() : van ? '' : tvBagsHtml(a, b),
    ],
    night && ['sun', 'The day is yours', `In ${shortName(a)}, without the bags`, left],
    at != null && [
      'clock',
      `Leave by ${lvClock(leave)}`,
      `To ${from || tvPlace(a, b)}${l?.gate || S.chair ? ` · there ${tvGate(a, b)} min early` : ''}`,
      tvStationHtml(a, b, a),
    ],
    [
      TV_ICON[by] || 'train',
      scenic ? scenic.name : what,
      [
        at != null ? lvClock(at) : '',
        minutes ? arTime(minutes) : '',
        at == null && l?.dep ? `usually ${lvClock(nuMins(l.dep))}` : '',
        at == null && from ? from : '',
        scenic
          ? `${scenic.stops.length} stops, about ${durationLabel(Math.round(roDay(scenic) / 30) * 30)} in all`
          : '',
      ]
        .filter(Boolean)
        .join(' · '),
      (at == null ? tvStationHtml(a, b, a) : '') +
        tvTilesHtml(a, b, date) +
        (night ? tvAboardHtml(a, b) : '') +
        (by === 'ferry' && btHas(a) ? btStuckFold(a) : '') +
        (car ? roDriveHtml(a, b) : '') +
        (at == null ? tvStationHtml(a, b, b) : ''),
    ],
    there != null && [
      'pin',
      `There about ${lvClock(there)}${night ? ', next morning' : ''}`,
      `${to || b.name}${shift ? ` · ${b.name} time` : ''}`,
      tvStationHtml(a, b, b),
    ],
    night
      ? [
          'home',
          'Drop your bags',
          `Ask for a shower and breakfast · check in from ${rmHour(kin.in)}`,
          '',
        ]
      : van
        ? ['home', 'At the campsite', 'Before dark, if you can', vnNightHtml(b)]
        : [
            'home',
            'Check in',
            `${b.safari ? 'Your camp meets the plane · from' : 'From'} ${rmHour(kin.in)}${
              b.safari || gap == null
                ? ''
                : gap >= 60
                  ? ` · ${Math.floor(gap / 60)} h free: drop bags, then lunch`
                  : gap > 0
                    ? ' · drop bags, then a short walk'
                    : ' · straight in'
            }`,
            today ? rmTodayHtml(b) : '',
          ],
  ].filter(Boolean);
  // No train time yet: a train that lands an hour before check-in leaves room to drop bags and eat.
  let hint = '';
  if (car) {
    if (shift)
      hint = `<p class="tv-aim">${icon('clock')}<span>${esc(b.name)}’s clock is <b>${esc(tvClockWords(shift))}</b></span></p>`;
  } else if (!night && btLeg(a, b)) {
    hint = btTopHtml(a, b, date, at);
  } else if (at == null && minutes && !night) {
    const aim = Math.max(
      k.out * 60 + 60,
      Math.round((kin.in * 60 - 60 - TV_TO_STATION - minutes[1]) / 30) * 30,
    );
    hint = `<p class="tv-aim">${icon('sun')}<span>A ${tvWord(a, b)} around <b>${esc(lvClock(aim))}</b> lands you close to check-in</span></p>`;
  }
  return `${hint}<ol class="lv-road tv-road">${stops.map(([ico, x, y, more], i) => tvStepHtml(ico, x, y, more, `tv-${a.id}-${ico}`, i === now, scenic && ico === 'car')).join('')}</ol>`;
}

function tvStepHtml(ico, x, y, more, keep, now, open = false) {
  const line = `<b>${esc(x)}</b>${y ? `<small>${esc(y)}</small>` : ''}`;
  return `<li class="tv-step${now ? ' now' : ''}"${now ? ' aria-current="step"' : ''}>${icon(ico)}${
    more
      ? `<details data-keep="${keep}" name="tv-steps"${open ? ' open' : ''}><summary><span>${line}</span>${icon('down')}</summary><div class="tv-more">${more}</div></details>`
      : `<div class="tv-line">${line}</div>`
  }</li>`;
}

// By day or by night, where both go: one tap, and the plan, the hotel nights and the cost follow.
// `where` keeps the route's and the day's copies apart: radios of one name share one tick.
function tvPickHtml(a, b, where) {
  const n = COSTS.nights?.[nightKey(a, b)];
  if (!n || czHop(a, b) || nightOnly(legKnown(a, b))) return '';
  const off = nightOff(a, b),
    on = !off && nightOn(a, b),
    day = legKnown(a, b)?.mode,
    name = `tvn-${where}-${a.id}-${b.id}`,
    opt = (v, ico, t) =>
      `<label class="chip-radio"><input type="radio" name="${name}" value="${v}" data-tv-night="${nightKey(a, b)}" ${Boolean(v) === on ? 'checked' : ''}${v && off ? ' disabled' : ''}><span>${icon(ico)}${t}</span></label>`,
    why = off || (!S.startDate && n.days ? nightDays(n.days) : ''),
    word = on ? 'One hotel night less' : why.replace(/^./, (x) => x.toUpperCase());
  return `<div class="tv-pick" role="radiogroup" aria-label="${esc(shortName(a))} to ${esc(shortName(b))}: by day or by night">${opt('', /flight/i.test(day || '') ? 'plane' : 'sun', /flight/i.test(day || '') ? 'Fly' : 'By day')}${opt('1', 'moon', esc(n.line.split(',')[0]))}${word ? `<small>${icon(on ? 'check' : 'info')}${esc(word)}</small>` : ''}</div>`;
}
function tvNightSet(key, on) {
  if (S.nights.includes(key) === on || !COSTS.nights?.[key]) return;
  S.nights = on ? [...S.nights, key] : S.nights.filter((k) => k !== key);
  persist();
  rerenderTrip();
}
// Places with no day of their own, for the free day before a night ride.
function tvLeftHtml(sch) {
  const all = sch.unplaced || [],
    list = all.filter((p) => p.kind !== 'shop').slice(0, 3),
    rest = all.filter((p) => !list.includes(p));
  return list.length
    ? `<div class="tv-left"><small>Time for one of these first</small>${list.map((p) => `<button type="button" class="rc-place" data-action="place" data-id="${p.id}">${visualTag(p.id)}<span>${esc(p.name)}</span></button>`).join('')}${rest.length ? `<details class="tv-rest" data-keep="left-${list[0].cityId}"><summary>${rest.length} more${icon('down')}</summary><p>${rest.map((p) => esc(p.name)).join(', ')}.</p></details>` : ''}</div>`
    : '';
}
// A night on board, calmer: what to keep close and what the cabin is like.
function tvAboardHtml(a, b) {
  const by = tvBy(a, b),
    row = (ico, x, y) =>
      `<li>${icon(ico)}<span><b>${esc(x)}</b><small>${esc(y)}</small></span></li>`;
  return `<ul class="lv-list tv-aboard">${row('bag', 'A small bag for the night', 'Water, toothbrush, a warm layer: the air con runs cold')}${row('shield', 'Passport, phone and money on you', 'In the bed with you, not in the big bag')}${row('clock', by === 'ferry' ? 'Eat before you board' : 'An alarm before your stop', by === 'ferry' ? 'Steadier low down, in the middle' : 'Nobody has to wake you')}</ul>${S.people === 1 ? `<button type="button" class="btn light small" data-action="sf-share" data-id="${a.id}">${icon('share')} Tell someone at home</button>` : ''}`;
}
// A flight from a place with no airport of its own starts with hours by boat or road.
function tvFlyNote(a, b) {
  const r = tvBy(a, b) === 'flight' && lvRide(a);
  if (!r || r.min[1] < 120) return '';
  const at = Math.ceil((420 + r.min[1] + lvBeThere(a)) / 30) * 30;
  return `${r.hub.name} is ${arTime(r.min)} away ${r.way.by === 'ferry' ? 'by boat and road' : 'by road'}. Fly after ${lvClock(at)}, or sleep near it the night before.`;
}
// The ride of the night before, on the first morning in the next city: { from, at, there, out } in
// minutes of today. With no time kept, the usual one.
function tvLastNight(list, i, today) {
  const y = list[i - 1];
  if (!y?.night) return null;
  const a = y.city,
    b = y.night,
    eve = tpShift(today, -1),
    l = tvLeg(a, b),
    kept = tvTrainAt(eve, a, b),
    at = kept ?? (l?.dep ? nuMins(l.dep) : null),
    min = l ? l.min[1] : y.leg.minutes;
  return {
    from: a,
    eve,
    kept: kept != null,
    there: at == null ? null : at + min - 1440 + tvShift(a, b, eve),
  };
}

// Seats, big bags, the fare and the window, as tiles.
function tvTilesHtml(a, b, date) {
  const l = tvLeg(a, b);
  if (!l) return '';
  const k = tvKit(a),
    o = tvOpens(l, date),
    tile = (ico, small, big, when = '', free = false) =>
      `<li class="en-tag${free ? ' en-free' : ''}">${icon(ico)}<small>${esc(small)}</small><b>${esc(big)}</b>${when ? `<span class="en-when">${esc(when)}</span>` : ''}</li>`;
  const rise = /Nozomi/.test(l.line) && date && date >= TV_RISE[0] && tlToday() < TV_RISE[0];
  const tiles = [
    l.seat === 'free'
      ? tile('check', 'Seats', 'Just get on', 'No booking', true)
      : tile(
          'calendar',
          l.seat === 'book' ? 'Book seats' : 'Seats',
          o?.short || (l.seat === 'book' ? 'Book ahead' : 'Free or reserved'),
          o?.more || (l.seat === 'both' ? 'Free cars too' : ''),
          o?.now,
        ),
    // Smart EX: every seat has its own code, read at the exit too, so one phone can't carry them all.
    l.opens === 'ex' && tile('ticket', 'QR tickets', 'One each', 'You need it to get out too'),
    l.big && k.big && tile('bag', 'Big suitcase', 'Book bag space', 'Over 160 cm in all'),
    (l.gate || S.chair) &&
      tile(
        S.chair ? 'wheel' : 'clock',
        `At ${tvPlace(a, b)}`,
        `${tvGate(a, b)} min before`,
        S.chair
          ? 'For the ramp and help'
          : tvFlies(a, b)
            ? l.kg
              ? 'Bags are weighed'
              : 'Passports and bags'
            : l.by === 'ferry'
              ? 'It leaves on time'
              : l.gate > 45
                ? 'Passports and bag check'
                : 'Bag X-ray',
      ),
    l.kg && tile('bag', 'Bags', `${l.kg} kg each`, 'Soft bag, hand bag counted'),
    l.cost &&
      tile(
        'coin',
        'Fare',
        mnRange(l.cost, l.cur || a.currency),
        [mnHomeRange(l.cost, l.cur || a.currency), rise ? 'More if bought from 1 Jul 2027' : '']
          .filter(Boolean)
          .join(' · '),
      ),
    l.view?.[b.id] &&
      tile('eye', 'The view', l.view[b.id].split(':')[0], l.view[b.id].split(':')[1]?.trim() || ''),
  ].filter(Boolean);
  // Pieced together by us (a train, then a boat), or from an older page: say so.
  const rough = l.rough
    ? `<p class="en-note">${icon('clock')}<span>Times are our estimate. Check them when you book.</span></p>`
    : '';
  return `<ul class="en-tiles tv-tiles">${tiles.join('')}</ul>${l.tip ? `<p class="en-note">${icon('info')}<span>${esc(l.tip)}</span></p>` : ''}${rough}`;
}

const tvCarBags = () =>
  `<ul class="lv-list"><li>${icon('bag')}<span><b>Out of sight in the trunk</b><small>At every stop on the way, not on the seats</small></span></li></ul>`;
// Where the bags go today.
function tvBagsHtml(a, b) {
  const k = tvKit(a),
    cur = a.currency,
    drop = b.moveDrop,
    rule = tvLeg(a, b)?.rule || k.rule,
    rows = [
      ['key', 'Keep at the stay', k.keep],
      rule && ['info', 'Bag rules', rule],
      (k.locker || k.lockerNote) && [
        'bag',
        `Station locker${k.locker ? ` · ${mnRange(k.locker, cur)}` : ''}`,
        k.lockerNote || 'A day, coins or a card',
      ],
      k.send && [
        'route',
        `Send ahead · ${mnRange(k.send.cost, cur)} a bag`,
        `${k.send.name}: ${k.send.how}`,
      ],
      drop?.drop && ['home', `Same day in ${b.name}`, drop.drop],
    ].filter(Boolean);
  const links = [
    k.send && external(k.send.url, `Sending bags ↗`),
    drop?.drop && external(drop.url, `${esc(b.name)} bag service ↗`),
    tvLeg(a, b)?.big && k.bigUrl && external(k.bigUrl, 'Big bags on the Shinkansen ↗'),
  ].filter(Boolean);
  return `<ul class="lv-list">${rows.map(([ico, x, y]) => `<li>${icon(ico)}<span><b>${esc(tvNb(x))}</b><small>${esc(y)}</small></span></li>`).join('')}</ul>${links.length ? `<p class="lv-links">${links.join(' · ')}</p>` : ''}`;
}

// A big station on the move: the tip for the one you leave from or the one you reach (`c`), picked
// by name from the move's "at" words (Tokyo or Shinagawa -> Tokyo Station).
function tvStationHtml(a, b, c) {
  const at = tvLeg(a, b)?.at?.[c.id] || '',
    big = (c.moveDrop?.big || []).find(
      ([n]) => at.includes(n) || at.includes(n.replace(/ Station$/, '')),
    );
  // The way to the Shinkansen gates is no help for a night train on the ordinary platforms.
  if (big && c === a && nightRide(a, b) && /Shinkansen/.test(big[1])) return '';
  return big
    ? `<p class="en-note tv-station">${icon('pin')}<span><b>${esc(big[0])}</b> ${esc(big[1])}</span></p>`
    : '';
}

// The whole travel day: the train's time, then the road.
function tvDayHtml(a, b, date, today = false) {
  const l = tvLeg(a, b),
    k = tvKit(a),
    at = tvTrainAt(date, a, b),
    t =
      at == null
        ? ''
        : `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
  return `<div class="tv-day" data-from="${a.id}" data-to="${b.id}" data-date="${esc(date || '')}">${tvDrive(a, b) ? '' : `<label class="lv-fly tv-time">${icon(tvIcon(a, b))}My ${tvWord(a, b)} <input type="time" data-tv-time value="${esc(t)}" aria-label="My ${tvWord(a, b)} from ${esc(a.name)}"></label>`}<div class="tv-roadbox">${tvRoadHtml(a, b, date, today)}${tvTellHtml(a, b, date)}</div>${l ? `<p class="mv-fine">Checked ${esc(k.checked || 'Dec 2026')} · ${external(tvUrl(a, b), 'Times and tickets ↗')}</p>` : ''}</div>`;
}
// The boat or train picked here is on this phone only. On a trip with friends one tap puts it in the
// group's plan, so everyone's day has the same time; nothing to tap once the plan has it.
const tvKind = (a, b) => (tvFlies(a, b) ? 'flight' : 'train');
function tvTellHtml(a, b, date) {
  const at = lvGet(tvTimeKey(date, a, b));
  if (!at || !date || date < tlToday() || !geTrip()) return '';
  if (
    plView(S.with).items.some(
      (i) =>
        i.kind === 'booking' &&
        i.type === tvKind(a, b) &&
        i.from === date &&
        i.time &&
        Math.abs(nuMins(i.time) - nuMins(at)) <= 5,
    )
  )
    return '';
  return `<button type="button" class="btn light small tv-tell" data-action="tv-tell">${icon('friends')} All on the ${esc(tpClock(at))}? Tell the group</button>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action="tv-tell"]'),
    box = b?.closest('.tv-day');
  if (!box) return;
  const [a, to] = [C[box.dataset.from], C[box.dataset.to]],
    { date } = box.dataset,
    row = {
      id: tsUuid(),
      kind: 'booking',
      title: `${tvWord(a, to).replace(/^./, (x) => x.toUpperCase())} to ${shortName(to)}`,
      booking_type: tvKind(a, to),
      city_id: a.id,
      starts_on: date,
      starts_at: lvGet(tvTimeKey(date, a, to)),
    };
  if (!plQueue(S.with, [{ k: 'p:add', row }])) return;
  for (const x of $$('.tv-tell')) if (x.closest('.tv-day').dataset.date === date) x.remove();
  toast('In the group’s plan, under Bookings.');
});

// Today on a travel day.
function tvTodayHtml(a, b, date) {
  return `<section class="lv-today tv-today" aria-label="Travel day">${ltStampHtml(a, b) || ''}${btWindHtml(a, b, date)}${tvDayHtml(a, b, date, true)}</section>`;
}

// The day before a move: where sending bags ahead works, today is the day to do it.
function tvTomorrowHtml(a, b, date) {
  const k = tvKit(a),
    wind = btWindHtml(a, b, date);
  // Only where bags land the next day (Swiss stations take two: the card says so).
  if (!k.send || (k.send.days || 1) !== 1 || !tvLeg(a, b)) return wind;
  return `<p class="rd-line tv-send">${icon('bag')}<span>Send big bags today? ${esc(tvNb(mnRange(k.send.cost, a.currency)))} a bag, at the front desk</span></p>`;
}

// Ready to go: the moves that need a seat booked, each with the day it opens.
function tvReadyRow() {
  const list = rdDayList(),
    first = S.startDate,
    moves = [];
  list.forEach((d, i) => {
    const to = d.to || d.night;
    if (!to) return;
    const l = tvLeg(d.city, to);
    // Seats past the fixed part of a loose trip can wait (src/longtrip.js).
    if (!l || l.seat === 'free' || ltOpenStop(to.id)) return;
    let date = null;
    if (first) {
      const x = new Date(first + 'T12:00:00Z');
      x.setUTCDate(x.getUTCDate() + i);
      date = x.toISOString().slice(0, 10);
    }
    moves.push({ a: d.city, b: to, l, date, o: tvOpens(l, date), held: tkRide(date, l) });
  });
  if (!moves.length) return null;
  const todo = moves.filter((m) => !m.held),
    open = todo.filter((m) => m.o?.now).length,
    rise = moves.some(
      (m) => /Nozomi/.test(m.l.line) && m.date && m.date >= TV_RISE[0] && tlToday() < TV_RISE[0],
    );
  const later = todo
    .filter((m) => !m.o?.now && m.date)
    .map((m) => m.o?.short)
    .filter(Boolean)[0];
  return {
    id: 'seats',
    ico: moves.every((m) => m.l.by === 'flight')
      ? 'plane'
      : moves.every((m) => m.l.by === 'ferry')
        ? 'ship'
        : 'train',
    title: moves.every((m) => (TV_ICON[m.l.by] || 'train') === 'train')
      ? 'Train seats'
      : moves.every((m) => m.l.by === 'flight')
        ? 'Flights on the way'
        : moves.every((m) => m.l.by === 'ferry')
          ? 'Boats to book'
          : 'Seats to book',
    auto: !todo.length,
    short: !todo.length
      ? 'Tickets kept'
      : open
        ? todo.length === 1
          ? 'Open to book now'
          : `${open} of ${todo.length} open to book`
        : later || `${todo.length} to book`,
    more: `<ul class="lv-list tv-seats">${moves
      .map(
        (m) =>
          `<li>${icon(m.held ? 'check' : TV_ICON[m.l.by] || 'train')}<span><b>${esc(m.a.name)} → ${esc(m.b.name)} · ${esc(m.l.line)}</b><small>${esc(
            (m.held
              ? [tvDay(m.date), 'Ticket kept']
              : [m.date ? tvDay(m.date) : '', m.o?.short, m.o?.more]
            )
              .filter(Boolean)
              .join(' · '),
          )}</small></span></li>`,
      )
      .join(
        '',
      )}</ul>${rise ? `<p class="en-note">${icon('coin')}<span>${esc(TV_RISE[1])}</span></p>` : ''}${moves.some((m) => m.l.big && tvKit(m.a).big) ? `<p class="en-note">${icon('bag')}<span>${esc(tvKit(moves[0].a).big)}</span></p>` : ''}`,
  };
}

// A new train time redraws the road in place.
document.addEventListener('change', (e) => {
  const pick = e.target.closest?.('[data-tv-night]');
  if (pick) return tvNightSet(pick.dataset.tvNight, Boolean(pick.value));
  const x = e.target.closest?.('[data-tv-time]');
  if (!x) return;
  const box = x.closest('.tv-day'),
    a = C[box.dataset.from],
    b = C[box.dataset.to],
    date = box.dataset.date || null;
  lvSet(tvTimeKey(date, a, b), x.value);
  const road = box.querySelector('.tv-roadbox'),
    open = road.querySelector('details[open]')?.dataset.keep;
  road.innerHTML = tvRoadHtml(a, b, date, !!box.closest('.tv-today')) + tvTellHtml(a, b, date);
  if (open) road.querySelector(`[data-keep="${open}"]`)?.setAttribute('open', '');
});
