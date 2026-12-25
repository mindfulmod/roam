// A trip of months. A week shows every stop and every day; three months would be a wall of them,
// planned as if nothing could change. So on a long trip:
//   - the route folds by country, the days by city, the cost by country: one line each
//   - what is behind you stays put: only the stops ahead can move, go or be put in between
//   - the plan can be loose: "Fixed as far as Quito" (S.firm, a city id, '' when all of it is).
//     Stays and seats are asked for up to there; later dates say "about"; near the end of the fixed
//     part Today asks what comes next
//   - months and weather are read for when you would be in each place, not for the day you leave.
const LT_DAYS = 28, // from here on a trip is counted in weeks
  LT_STOPS = 8; // more stops than this fold
const ltIds = () => S.trip.filter((id) => C[id]),
  ltDays = (id) => S.days[id] || C[id].days,
  ltLong = () => ltIds().length > 1 && totalDays() + transferDays() >= LT_DAYS,
  // Stops that follow each other in one country.
  ltRuns = () =>
    ltIds().reduce((out, id) => {
      const last = out.at(-1);
      if (last?.land === C[id].country) last.ids.push(id);
      else out.push({ land: C[id].country, ids: [id] });
      return out;
    }, []),
  ltFolds = () => ltIds().length > LT_STOPS && ltRuns().length > 2,
  ltDayFolds = () => ltIds().length > LT_STOPS;

// How many of the route's days fall in good months, leaving at the start of month `m`.
function ltBest(ids, each, m) {
  let at = 0,
    good = 0;
  for (const id of ids) {
    if (bestIn(C[id], ltMonth(m, at))) good += each[id];
    at += each[id] + 1;
  }
  return good;
}
// The month it is `days` after the start of month `m`; within four weeks it is still that one.
const ltMonth = (m, days) => ((m - 1 + (days < LT_DAYS ? 0 : Math.floor(days / 30.4))) % 12) + 1;
// Each city of the trip with the month you reach it in, leaving in month `m`.
function ltMonths(m) {
  let at = 0;
  return ltIds().map((id) => {
    const x = { c: C[id], m: ltMonth(m, at), days: ltDays(id) };
    at += x.days + 1;
    return x;
  });
}

// ---------------------------------------------------------------- what is behind you
// The stops that can't change any more: the ones you have been to and the one you are in, or on
// your way to. 0 before the trip and after it.
function ltStuck() {
  const d = rdDates();
  // By the group's own dates: home before the others, you still can't move where they are.
  if (!d || S.trip.length < 2 || d.today < d.first || d.today > d.all) return 0;
  // The day before a city's first is the way there.
  return S.trip.filter((id, i) => tpShift(tkFirstDay(id), i ? -1 : 0) <= d.today).length;
}
// The fewest days a city can have now: all of them once you have left, what has passed while there.
function ltLeast(id) {
  const n = ltStuck(),
    i = S.trip.indexOf(id);
  if (i < 0 || i >= n) return 1;
  if (i < n - 1) return ltDays(id);
  return Math.max(1, Math.min(ltDays(id), tpDays(tkFirstDay(id), tlToday()) + 1));
}
// Whether a stop can still be taken out or moved; says why when it can't.
function ltHeld(id) {
  const n = ltStuck(),
    i = S.trip.indexOf(id);
  if (i < 0 || i >= n) return false;
  toast(
    i === n - 1
      ? `You are in ${shortName(C[id])} now. Change its days instead.`
      : `You have been to ${shortName(C[id])}. It stays in your trip.`,
  );
  return true;
}
// Where a new city adds least to the way, never before a stop you have reached. Shorter trips, and
// ones where the end is about as good, get it at the end, where people look for it.
function ltSpot(id) {
  const ids = ltIds(),
    end = S.trip.length;
  if (ids.length < 5 || ids.length !== end || !C[id]) return end;
  const adds = (i) =>
      (i ? hav(C[ids[i - 1]], C[id]) : 0) +
      (i < end ? hav(C[id], C[ids[i]]) : 0) -
      (i && i < end ? hav(C[ids[i - 1]], C[ids[i]]) : 0),
    // The first city is where you fly in: nothing goes before it.
    from = Math.max(1, ltStuck());
  let best = end;
  for (let i = from; i < end; i++) if (adds(i) < adds(best)) best = i;
  return adds(end) - adds(best) > 300 ? best : end;
}
function ltAdded(id) {
  const i = S.trip.indexOf(id);
  toast(
    `${shortName(C[id])} added between ${shortName(C[S.trip[i - 1]])} and ${shortName(C[S.trip[i + 1]])}.`,
    {
      label: 'Put last',
      run: () => {
        S.trip = [...S.trip.filter((x) => x !== id), id];
        persist();
        route();
      },
    },
  );
  if (location.hash.startsWith('#/trip')) ltShow(id);
}
// Open the folds a stop sits in.
const ltOpenUp = (el) => {
  for (let d = el?.closest('details'); d; d = d.parentElement?.closest('details')) d.open = true;
  return el;
};
const ltCard = (id) =>
  $(`.routecard [data-action="trip-pick"][data-id="${id}"]`)?.closest('.routecard');
function ltShow(id) {
  // A city just added may still be loading; the page draws first, then its card can be shown.
  if (!withCities(S.trip, () => setTimeout(() => ltShow(id)))) return;
  const el = ltOpenUp(ltCard(id));
  el?.classList.add('just-moved');
  el?.scrollIntoView({ block: 'center', behavior: smoothly() });
}

// ---------------------------------------------------------------- how far it is fixed
// The place in the route of the last stop that is fixed. The last one of all when the plan is.
function ltFirm() {
  const i = S.firm && ltLong() && S.startDate ? S.trip.indexOf(S.firm) : -1;
  return i < 0 ? S.trip.length - 1 : i;
}
const ltLoose = () => ltFirm() < S.trip.length - 1,
  ltOpenStop = (id) => S.trip.indexOf(id) > ltFirm();
const ltDay = (iso) => stDate(iso, { day: 'numeric', month: 'short' });
// "6–9 Feb", "about 28 Feb – 3 Mar".
function ltWhen(id, to = id) {
  if (!S.startDate) return '';
  const a = tkFirstDay(id),
    b = tpShift(tkFirstDay(to), ltDays(to) - 1),
    words =
      a === b
        ? ltDay(a)
        : a.slice(0, 7) === b.slice(0, 7)
          ? `${Number(a.slice(8))}–${ltDay(b)}`
          : `${ltDay(a)} – ${ltDay(b)}`;
  return (ltOpenStop(to) ? 'about ' : '') + words;
}
function ltFirmHtml(where) {
  if (!ltLong() || !S.startDate) return '';
  const from = Math.max(0, ltStuck() - 1),
    at = ltFirm();
  return `<div class="field lt-firm"><label for="lt-firm-${where}">Fixed as far as</label><select id="lt-firm-${where}" data-lt-firm>${S.trip
    .slice(from, -1)
    .map(
      (id, i) =>
        `<option value="${id}"${from + i === at ? ' selected' : ''}>${esc(shortName(C[id]))}, ${esc(ltDay(tpShift(tkFirstDay(id), ltDays(id) - 1)))}</option>`,
    )
    .join(
      '',
    )}<option value=""${ltLoose() ? '' : ' selected'}>All of it</option></select><small>${ltLoose() ? 'Later stops can still change' : 'Keep the rest open and book as you go'}</small></div>`;
}
document.addEventListener('change', (e) => {
  if (!e.target.matches?.('[data-lt-firm]')) return;
  S.firm = validCity(e.target.value) ? e.target.value : '';
  persist();
  tfRedraw();
});

// The last days of the fixed part: what comes next is asked on the road, one tap each.
function ltNextHtml() {
  const n = ltStuck(),
    d = rdDates();
  if (!n || d.today > d.last || !ltLoose() || n - 1 < ltFirm() || n >= S.trip.length) return '';
  const id = S.trip[n - 1],
    next = S.trip[n],
    // Days here after today; none while still on the way.
    left = ltDays(id) - 1 - tpDays(tkFirstDay(id), d.today);
  if (left > 2 || d.today < tkFirstDay(id)) return '';
  const a = C[id],
    b = C[next];
  return `<section class="lt-next" aria-label="What comes next">${ltForkSvg()}<h3>After ${esc(shortName(a))}, it’s open</h3><p>${left ? `${left} more day${left > 1 ? 's' : ''} here` : 'Your last day here'}, then ${esc(shortName(b))}${leg(a, b).minutes ? `, about ${durationLabel(leg(a, b).minutes)}` : ''}.</p><div class="actions"><button class="btn small" data-action="lt-go" data-id="${next}">${icon('check')} Go to ${esc(shortName(b))}</button><button class="btn light small" data-action="days" data-id="${id}" data-dir="1">${icon('plus')} Stay a day</button><button class="btn light small" data-action="lt-route" data-id="${next}">${icon('route')} Change the way</button></div></section>`;
}
// A road that parts: drawn once, in the page's own colours.
const ltForkSvg = () =>
  `<svg class="lt-fork" viewBox="0 0 120 64" aria-hidden="true"><path class="r" d="M60 64C60 44 58 38 40 26S14 10 6 2M60 64C60 44 62 38 80 26S106 10 114 2"/><path class="m" d="M60 62C60 45 58 38 41 27S16 12 9 5"/><path class="m o" d="M60 62C60 45 62 38 79 27S104 12 111 5"/><path class="s" d="M60 34V14"/><path class="b" d="M46 10h22l5 5-5 5H46z"/></svg>`;

// Seats held for a day the plan no longer travels on, after a stop was added or a stay grew.
function ltClashHtml() {
  const d = rdDates();
  if (!d || !ltLong()) return '';
  const list = rdDayList(),
    off = tkTrip().filter((t) => {
      if (t.kind !== 'flight' || t.far || !t.day || t.day < d.today) return false;
      const i = tpDays(d.first, t.day),
        x = list[i];
      return i > 1 && i < list.length - 1 && !x?.to && !x?.night;
    });
  return off
    .map(
      (t) =>
        `<p class="lt-clash">${icon('plane')}<span><b>${esc(t.title)}</b> is for ${esc(ltDay(t.day))}. The plan has you in ${esc(shortName(list[tpDays(d.first, t.day)].city))} that day.</span></p>`,
    )
    .join('');
}

// ---------------------------------------------------------------- the route, a country at a time
// The sky you would meet there: the star of a good month, or what the month brings.
function ltSky(id) {
  const m = S.startDate && Number(tkFirstDay(id).slice(5, 7));
  if (!m) return null;
  if (bestIn(C[id], m)) return ['star', 'good months'];
  const w = wxMonth(C[id], m);
  return w.storm
    ? ['storm', 'storm season']
    : w.heat
      ? ['thermo', 'hot']
      : w.cold
        ? ['snow', 'freezing']
        : w.wet
          ? ['umbrella', 'rainy season']
          : null;
}
// One mark for a country: a warning wins only when it is most of the stay.
function ltSkyHtml(ids) {
  const days = {};
  for (const id of ids) {
    const s = ltSky(id);
    if (s) days[s] = (days[s] || 0) + ltDays(id);
  }
  const [top] = Object.entries(days).sort((a, b) => b[1] - a[1]);
  if (!top || top[1] * 2 < ids.reduce((n, id) => n + ltDays(id), 0))
    return '<span class="lt-sky"></span>';
  const [ico, say] = top[0].split(',');
  return `<span class="lt-sky ${ico}" title="${say}">${icon(ico)}<span class="sr-only">${say}</span></span>`;
}
const ltStops = (n) => `${n} stop${n > 1 ? 's' : ''}`;
function ltRouteHtml() {
  if (!ltFolds()) return S.trip.map(tripCityCard).join('');
  const stuck = ltStuck(),
    firm = ltFirm(),
    seen = {};
  let at = 0;
  return `<div class="lt-road">${ltRuns()
    .map(({ land, ids }) => {
      const from = at,
        n = (seen[land] = (seen[land] || 0) + 1);
      at += ids.length;
      const been = at < stuck || (at === stuck && stuck === S.trip.length),
        here = !been && from < stuck,
        open = from > firm,
        cards = ids
          .map(
            (id, i) =>
              tripCityCard(id, from + i) +
              (from + i === firm && firm < S.trip.length - 1 && i < ids.length - 1
                ? '<p class="lt-open">Open from here</p>'
                : ''),
          )
          .join('');
      return `<details class="lt-land lt-fold${been ? ' been' : ''}${here ? ' here' : ''}${open ? ' open-road' : ''}" data-keep="land-${countrySlug(land)}-${n}"><summary><span class="lt-stone">${been ? icon('check') : landHtml([land])}</span><span class="lt-what"><b>${esc(land)}</b><small>${esc(ids.map((id) => shortName(C[id])).join(' · '))}</small></span><span class="lt-end"><b>${ltSpan(ids)} days</b><small>${esc(S.startDate ? ltWhen(ids[0], ids.at(-1)).replace('about ', '') : ltStops(ids.length))}</small></span>${been ? '' : ltSkyHtml(ids)}${icon('down')}</summary>${cards}</details>${firm === at - 1 && firm < S.trip.length - 1 ? '<p class="lt-open">Open from here</p>' : ''}`;
    })
    .join('')}</div>`;
}
// Days from the first to the last of some stops, the moves between them too.
const ltSpan = (ids) => ids.reduce((n, id) => n + ltDays(id), ids.length - 1);

// ---------------------------------------------------------------- the days, a city at a time
function ltCityTop(id, gone) {
  const c = C[id],
    d = rdDates(),
    i = S.trip.indexOf(id),
    here = !gone && ltStuck() === i + 1,
    n = ltDays(id);
  return `<details class="lt-city lt-fold${here ? ' here' : ''}" data-keep="${gone ? 'gone' : 'city'}-${id}"${here ? ' open' : ''}><summary><span class="lt-what"><b>${esc(shortName(c))}</b><small>${n} day${n > 1 ? 's' : ''}${d ? ` · ${esc(ltWhen(id))}` : ''}</small></span>${icon('down')}</summary>`;
}

// ---------------------------------------------------------------- the cost, a country at a time
function ltReceipt(lines, row, sum) {
  const at = lines.findIndex((l) => l.head);
  if (!ltFolds() || at < 0) return lines.map(row).join('');
  const groups = [],
    after = [];
  let on = null;
  for (const l of lines.slice(at)) {
    if (l.head) {
      const land = C[l.id].country;
      if (groups.at(-1)?.land !== land) groups.push({ land, lines: [], n: 0, ids: [] });
      on = groups.at(-1);
      on.ids.push(l.id);
    }
    if (l.part === 'pass') {
      after.push(l);
      continue;
    }
    on.lines.push(l);
    if (!l.head) on.n += sum(l);
  }
  return (
    lines.slice(0, at).map(row).join('') +
    groups
      .map(
        (g, i) =>
          `<details class="lt-cost lt-fold" data-keep="cost-${i}"><summary><span class="lt-what"><b>${esc(g.land)}</b><small>${ltSpan(g.ids)} days · ${cash(g.n / ltSpan(g.ids) / S.people)} a day${S.people > 1 ? ' each' : ''}</small></span><b>${cash(g.n)}</b>${icon('down')}</summary>${g.lines.map(row).join('')}</details>`,
      )
      .join('') +
    after.map(row).join('')
  );
}

// ---------------------------------------------------------------- the seasons along the way
// Days in good months for these stops in this order, from the trip's first day.
function ltGood(ids) {
  let day = S.startDate,
    good = 0;
  for (const id of ids) {
    for (let i = 0; i < ltDays(id); i++, day = tpShift(day, 1))
      if (bestIn(C[id], Number(day.slice(5, 7)))) good++;
    day = tpShift(day, 1);
  }
  return good;
}
// A month in the Dates step: said for the whole way, not for every city in that one month. The star is
// for good weather most of the way; a warning is for at least a third of the days.
function ltMonthInfo(m) {
  const list = ltMonths(m),
    all = list.reduce((n, x) => n + x.days, 0),
    share = (f) => list.reduce((n, x) => n + (f(x) ? x.days : 0), 0) / all,
    much = (k) => share((x) => wxMonth(x.c, x.m)[k]) >= 0.33,
    best = share((x) => bestIn(x.c, x.m)) >= 0.6,
    ico = much('storm')
      ? 'storm'
      : much('heat')
        ? 'thermo'
        : much('cold')
          ? 'snow'
          : much('wet')
            ? 'umbrella'
            : '',
    peak = share((x) => COSTS.seasons?.[x.c.id]?.[x.m - 1] === 'P') >= 0.33;
  return {
    best,
    ico,
    say: [
      best && 'good weather most of the way',
      { storm: 'storm season', thermo: 'hot', snow: 'freezing', umbrella: 'rainy season' }[ico],
      peak && 'peak crowds',
    ].filter(Boolean),
    peak,
  };
}
// The same trip the other way round, when that is clearly kinder to the weather.
function ltTurnHtml() {
  const ids = ltIds(),
    d = rdDates();
  if (!d || d.today >= d.first || ids.length < 5 || !ltLong() || tripBack()) return '';
  if (S.checklist.includes('lt-turn')) return '';
  const now = ltGood(ids),
    turned = ltGood([...ids].reverse());
  if (turned - now < Math.max(7, totalDays() * 0.12)) return '';
  return `<section class="lt-turn"><h3>Better the other way round</h3><p>Start in ${esc(shortName(C[ids.at(-1)]))} and ${turned} of ${totalDays()} days fall in good months, not ${now}.</p><div class="actions"><button class="btn small" data-action="lt-turn">${icon('shuffle')} Turn it round</button><button class="btn ghost small" data-action="lt-keep">Keep it</button></div></section>`;
}

// ---------------------------------------------------------------- borders
// By land there is often nobody who makes you stop: the stamp is yours to ask for.
const ltByLand = (a, b) => a.country !== b.country && tvBy(a, b) !== 'flight';
const ltStampHtml = (a, b) =>
  ltByLand(a, b) && (a.entry?.stamp || b.entry?.stamp)
    ? `<p class="lt-stamp">${icon('passport')}<span>At the border, have your passport stamped out of ${esc(a.country)} and into ${esc(b.country)}.</span></p>`
    : '';
// Rows for Ready to go: a ticket out, and what a land border asks for on top.
function ltEntryRows(list) {
  const rows = [],
    out = list.filter((x) => x.e.onward);
  if (ltLoose() && out.length)
    rows.push({
      id: 'onward',
      ico: 'ticket',
      title: 'A ticket out',
      short: `${listNames(out.map((x) => x.name).slice(0, 2))}${out.length > 2 ? ` +${out.length - 2}` : ''} can ask for one`,
      more: `<p>With an open plan, keep a booked bus or flight out of the country to show when you arrive in ${esc(listNames(out.map((x) => x.name)))}.</p>`,
    });
  const hops = rdDayList().filter((d) => d.to || d.night);
  for (const x of list.filter((y) => y.e.land)) {
    const l = x.e.land;
    if (
      hops.some((d) => {
        const to = d.to || d.night;
        return to.country === x.name && l.from.includes(d.city.country) && ltByLand(d.city, to);
      })
    )
      rows.push({
        id: 'land',
        ico: 'sign',
        title: l.title,
        short: `For ${x.name} by land`,
        more: `<p>${esc(l.text)}</p><p>Flying in, you are not asked for it. ${external(x.e.src || x.e.url || 'https://travel.gc.ca/destinations/' + countrySlug(x.name), 'Official page ↗')}</p>`,
      });
  }
  return rows;
}
// On the road, in a country you are planned to overstay.
function ltOverHtml() {
  const d = rdDates();
  if (!d || d.today < d.first || !enOurs()) return '';
  const day = rdDayList()[tpDays(d.first, d.today)],
    land = (day?.to || day?.city)?.country,
    x = enLongStays(enTripCountries()).find((y) => y.name === land);
  return x
    ? `<p class="lt-clash">${icon('passport')}<span><b>${esc(x.name)}: ${x.days} days planned, ${x.e.days} allowed.</b> ${esc(x.e.ext || 'Leave in time, or ask for more days before they run out.')}</span></p>`
    : '';
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action^="lt-"]');
  if (!b) return;
  const a = b.dataset.action,
    id = b.dataset.id;
  if (a === 'lt-go') {
    S.firm = id === S.trip.at(-1) ? '' : id;
    persist();
    tfRedraw();
    toast(`${shortName(C[id])} is next.`);
  } else if (a === 'lt-route') ltShow(id);
  else if (a === 'lt-keep') {
    S.checklist = [...S.checklist, 'lt-turn'];
    persist();
    tfRedraw();
  } else if (a === 'lt-turn') {
    const before = [...S.trip],
      firm = S.firm;
    S.trip = [...before].reverse();
    S.firm = '';
    persist();
    tfRedraw();
    toast('Turned round', {
      label: 'Undo',
      run: () => {
        Object.assign(S, { trip: before, firm });
        persist();
        tfRedraw();
      },
    });
  }
});
