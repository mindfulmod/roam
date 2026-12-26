// The start of a trip: "where do I even start?" is the first wall people hit (decision overload,
// fear of booking in the wrong order). Four stops on a little road at the top of a planned trip:
// Cities, Days, Dates, Book. One step is open at a time; each needs one tap. Book lists what to
// book in a calm order, each with when: flights, then stays, then must-book sights, then trains.
// Gone once every stop is done (Ready to go takes over), and never shown once the trip starts.
// Ticks live in S.checklist: pl-days, rd-flights, rd-stays, rd-book, pl-trains.
let psOpen = null;

const psDone = (id) => S.checklist.includes(id);

function psSteps() {
  // What is held as a ticket is booked (src/tickets.js): only the rest is asked for.
  const beds = [...new Set(S.trip)].filter((id) => C[id] && !ltOpenStop(id)),
    slept = beds.filter((id) => tkBed(id)).length,
    stays = slept === beds.length,
    flights = tkFlights(),
    rides = tkRides(),
    asks = rdDayList()
      .flatMap((d) => d.items || [])
      .filter((p) => rdMust(p) && !wkShutStay(p)),
    must = tkToBook(asks),
    trains = S.trip
      .slice(1)
      .some((id, i) => /train|rail|shinkansen|bus|ferry/i.test(leg(C[S.trip[i]], C[id]).mode)),
    // On the water all the way, or only some of it.
    boats = S.trip
      .slice(1)
      .map((id, i) => tvBy(C[S.trip[i]], C[id]) === 'ferry')
      .reduce((n, x) => n + x, 0),
    ground = !boats
      ? 'Trains'
      : S.van.on && vnStops().length === S.trip.length
        ? 'The ferry'
        : boats === S.trip.length - 1
          ? 'Boats'
          : 'Boats and trains',
    // Small planes between safari camps are booked with the camp, and far ahead (src/safari.js).
    planes = rides.planes,
    way = gwRow(),
    book = [
      ['rd-flights', ...way, flights === 'both', tkWay()[flights]],
      [
        'rd-stays',
        'moon',
        S.van.on ? 'Campsites, and the first night' : 'Stays',
        `Right after ${way[0] === 'plane' ? 'flights' : 'that'}`,
        stays,
        slept && (stays ? 'Every city set' : `${slept} of ${beds.length} cities set`),
      ],
      S.van.on &&
        vnStops().length > 0 && [
          'rd-van',
          'camper',
          'The van',
          'Months ahead for December to March',
          false,
          '',
        ],
      asks.length && [
        'rd-book',
        'calendar',
        must.length === 1 ? must[0].name : `${must.length || asks.length} must-book`,
        'When tickets open',
        !must.length,
        !must.length && 'Tickets kept',
      ],
      (trains || planes > 0) && [
        'pl-trains',
        planes ? 'plane' : /^(Boats|The ferry)$/.test(ground) ? 'ship' : 'train',
        planes ? (trains ? 'Flights and buses between' : 'Flights between') : ground,
        ground === 'The ferry' ? 'With the van: summer boats fill up' : 'A few weeks before',
        rides.all > 0 && rides.held === rides.all,
        rides.held &&
          (rides.held === rides.all ? 'Tickets kept' : `${rides.held} of ${rides.all} kept`),
      ],
    ]
      .filter(Boolean)
      .map(([id, ico, label, when, auto, kept]) => {
        // Booked, but for the days the trip had before (src/changed.js).
        const moved = chWord(id);
        return {
          id,
          ico,
          label,
          when,
          kept: moved || kept,
          done: !moved && (auto || psDone(id)),
        };
      });
  return [
    { key: 'cities', ico: 'map', label: 'Cities', done: S.trip.length > 0 },
    { key: 'days', ico: 'clock', label: 'Days', done: psDone('pl-days') },
    { key: 'dates', ico: 'calendar', label: 'Dates', done: Boolean(S.startDate) },
    { key: 'book', ico: 'check', label: 'Book', done: book.every((b) => b.done), book, must },
  ];
}

// Take a city out in one tap, like an item in a checkout basket (Undo comes up after).
const psOut = (id) =>
  `<button class="iconbtn ps-out" data-action="trip-out" data-id="${id}" aria-label="Remove ${esc(C[id].name)} from trip" title="Remove">${icon('close')}</button>`;

function psPanel(st) {
  if (st.key === 'cities')
    return `<ul class="ps-cities">${S.trip
      .map(
        (id) =>
          `<li>${photoTag(id, '', true, true)}<a href="#/city/${id}"><b>${esc(C[id].name)}</b><small>${esc(C[id].country)}</small></a>${psOut(id)}</li>`,
      )
      .join(
        '',
      )}</ul><button class="btn light small" data-action="choose-cities">${icon('plus')} Add a city</button>`;
  if (st.key === 'days') {
    const rows = S.trip
      .map((id) => {
        const c = C[id],
          n = S.days[id] || c.days;
        return `<li><b>${esc(c.name)}</b><span class="ps-step"><button class="iconbtn" data-action="days" data-id="${id}" data-dir="-1" aria-label="Fewer days in ${esc(c.name)}">${icon('minus')}</button><span>${n}</span><button class="iconbtn" data-action="days" data-id="${id}" data-dir="1" aria-label="More days in ${esc(c.name)}">${icon('plus')}</button></span>${psOut(id)}${
          // What most stay, said plainly; when yours differs it is one tap to take it.
          n !== c.days
            ? `<button type="button" class="ps-most" data-action="days" data-id="${id}" data-dir="${c.days - n}" aria-label="Set ${esc(c.name)} to ${c.days} days, what most stay">Most stay ${c.days}</button>`
            : ''
        }</li>`;
      })
      .join('');
    const move = transferDays() - (tripBack() ? 1 : 0);
    return `<ul class="ps-days">${rows}</ul><p class="ps-line">${icon('route')}${totalDays() + transferDays()} days${move ? ` · ${move} on the move` : ''}${S.trip.every((id) => (S.days[id] || C[id].days) === C[id].days) ? ' · what most stay' : ''}</p><button class="btn small" data-action="ps-ok" data-id="pl-days">${icon('check')} Looks good</button>`;
  }
  if (st.key === 'dates') return psDatesHtml();
  const from = budgetOrigin()?.name,
    to = C[S.trip[0]]?.name,
    land = gwLand(),
    fly = typeof feFlyDay === 'function' ? feFlyDay() : '',
    flights =
      land !== null
        ? gwWayUrl(land)
        : `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights${from ? ' from ' + from : ''} to ${to}${S.startDate ? ' on ' + (fly || S.startDate) : ''}`)}`;
  return `<p class="ps-line ps-made">${icon('check')}Your plan is made. Book in this order, ${lmClose() ? 'today if you can' : 'when you like'}.</p><ol class="ps-book">${st.book
    .map(
      (b) =>
        `<li class="${b.done ? 'done' : ''}"><label class="tick rd-tick"><input type="checkbox" data-checklist="${b.id}" aria-label="${esc(b.label)} booked" ${b.done ? 'checked' : ''}><span aria-hidden="true">${icon('check')}</span></label>${icon(b.ico)}<span class="ps-what"><b>${esc(b.label)}</b><small>${esc(b.kept || bwWhen(b.id) || lmBook(b.id) || b.when)}</small>${b.id === 'rd-flights' && !b.done && fly ? `<small>Fly ${feDay(fly)}, land ${feDay(S.startDate)}</small>` : ''}</span>${
          b.id === 'rd-flights'
            ? b.done
              ? ''
              : external(
                  flights,
                  `${icon('search')}<span class="sr-only">${land !== null ? 'See the way there' : 'Search flights'}</span>`,
                  'iconbtn',
                )
            : b.id === 'rd-van'
              ? `<button class="iconbtn" data-action="vn-open" aria-label="Open the van">${icon('arrow')}</button>`
              : b.id === 'rd-stays' && !S.van.on && STAY_CITIES.has(S.trip[0])
                ? `<button class="iconbtn" data-action="ws-jump" data-id="${S.trip.find((id) => !tkBed(id)) || S.trip[0]}" aria-label="Which area to stay in">${icon('pin')}</button>`
                : b.id === 'rd-book' && st.must[0]
                  ? `<button class="iconbtn" data-action="place" data-id="${st.must[0].id}" aria-label="Open ${esc(st.must[0].name)}">${icon('arrow')}</button>`
                  : ''
        }</li>`,
    )
    .join('')}</ol>${psDone('rd-flights') ? '' : lmNightHtml()}${suLinkHtml()}${bwExtraHtml()}`;
}

// ---------- Dates: pick a month by how it will feel, then the day ----------
// A bare date box asks "when?" with nothing to go on. Above it, the next twelve months as small
// tickets for this trip's cities: a star when every city is at its best, the weather that month
// usually brings (storm, heat, cold, rain) and a queue when it is peak season. One tap puts the
// first day on a Saturday in that month (or the same day of the month you had); the box below
// fine-tunes it, and the trip's last day shows right away.
const PS_CROWD = 'LSHP';
function psMonthList() {
  const t = new Date(tlToday() + 'T12:00:00Z'),
    out = [];
  // Late in a month, this month is nearly gone: start with the next one.
  let y = t.getUTCFullYear(),
    m = t.getUTCMonth() + 1 + (t.getUTCDate() > 20 ? 1 : 0);
  for (let i = 0; i < 12; i++, m++) {
    if (m > 12) ((m = 1), y++);
    out.push({ y, m });
  }
  return out;
}
function psMonthInfo(m) {
  if (ltLong()) return ltMonthInfo(m);
  const cs = S.trip.map((id) => C[id]).filter(Boolean),
    w = cs.map((c) => (typeof wxMonth === 'function' ? wxMonth(c, m) : {})),
    crowd = Math.max(...cs.map((c) => PS_CROWD.indexOf(COSTS.seasons?.[c.id]?.[m - 1] || 'S'))),
    storm = w.some((d) => d.storm),
    heat = Math.max(0, ...w.map((d) => d.heat || 0)),
    cold = Math.max(0, ...w.map((d) => d.cold || 0)),
    wet = w.some((d) => d.wet);
  return {
    best: cs.length > 0 && cs.every((c) => bestIn(c, m)),
    ico: storm ? 'storm' : heat ? 'thermo' : cold ? 'snow' : wet ? 'umbrella' : '',
    say: [
      cs.every((c) => bestIn(c, m)) && 'best time',
      storm && 'storm season',
      heat === 2 ? 'very hot' : heat && 'hot',
      cold && 'freezing',
      wet && 'rainy season',
      crowd >= 3 ? 'peak crowds' : crowd === 2 ? 'busy' : crowd === 0 && 'quiet',
    ].filter(Boolean),
    peak: crowd >= 3,
  };
}
// The first day a month ticket picks: the day of the month you had, else that month's first
// Saturday; never earlier than a week from today.
function psMonthDay(y, m) {
  const pad = (n) => String(n).padStart(2, '0'),
    soon = new Date(tlToday() + 'T12:00:00Z');
  soon.setUTCDate(soon.getUTCDate() + 7);
  const had = S.startDate ? Number(S.startDate.slice(8, 10)) : 0,
    last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  let d;
  if (had && had <= last) d = new Date(Date.UTC(y, m - 1, had, 12));
  else {
    d = new Date(Date.UTC(y, m - 1, 1, 12));
    d.setUTCDate(1 + ((6 - d.getUTCDay() + 7) % 7));
  }
  if (d < soon) d = soon;
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
const psDay = (iso) =>
  dateGB(new Date(iso + 'T12:00:00Z'), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
function psDatesHtml() {
  const on = S.startDate?.slice(0, 7),
    list = psMonthList(),
    names = S.trip.length === 1 ? C[S.trip[0]].name : 'your cities',
    tiles = list
      .map(({ y, m }, i) => {
        const k = `${y}-${String(m).padStart(2, '0')}`,
          x = psMonthInfo(m),
          year = m === 1 && i > 0 ? `<i>${y}</i>` : '';
        return `<li><button type="button" class="ps-mo${x.best ? ' best' : ''}${k === on ? ' on' : ''}" data-action="ps-month" data-id="${k}" aria-pressed="${k === on}" aria-label="${esc(`${PK_MONTH[m - 1]} ${y}${x.say.length ? ': ' + x.say.join(', ') : ''}`)}"><small aria-hidden="true">${PK_MONTH[m - 1]}${year}</small><span class="ps-mo-ic" aria-hidden="true">${x.best ? icon('star') : ''}${x.ico ? icon(x.ico) : ''}${x.peak ? icon('queue') : ''}</span></button></li>`;
      })
      .join(''),
    span = rdDates();
  // A small key for only the marks this trip's months show, one word each.
  const marks = list.map(({ m }) => psMonthInfo(m)),
    key = [
      ['storm', 'Storms'],
      ['thermo', 'Hot'],
      ['snow', 'Freezing'],
      ['umbrella', 'Rainy'],
    ]
      .filter(([ico]) => marks.some((x) => x.ico === ico))
      .concat(marks.some((x) => x.peak) ? [['queue', 'Crowds']] : [])
      .map(([ico, t]) => `<span>${icon(ico)}${t}</span>`)
      .join('');
  return `<p class="ps-mo-h">${icon('star')}<span>${ltLong() ? 'Best month to leave' : `Best time for ${esc(names)}`}</span></p><ol class="ps-months" aria-label="Pick a month">${tiles}</ol>${key ? `<p class="ps-mo-key" aria-hidden="true">${key}</p>` : ''}<label class="ps-date">${icon('calendar')}<span>First day</span><input type="date" id="plan-date" value="${esc(S.startDate)}" min="${tlToday()}"></label>${
    span
      ? `<p class="ps-span">${icon('route')}<span>${esc(psDay(span.first))} → ${esc(psDay(span.last))}</span><small>${span.span} days</small></p>${ltFirmHtml('step')}${lmNightHtml()}<button class="btn small" data-action="ps-step" data-id="book">${icon('check')} Looks good</button>`
      : ''
  }`;
}
// A first plan made after saying when ("February" while choosing) opens on Dates with that month
// picked, ready to say yes to or change.
function psCarryMonth() {
  const x = B().month && psMonthList().find(({ m }) => m === B().month);
  if (!x) return;
  S.startDate = psMonthDay(x.y, x.m);
  psOpen = 'dates';
}
function psPickMonth(k) {
  const [y, m] = k.split('-').map(Number),
    had = S.startDate;
  S.startDate = psMonthDay(y, m);
  psOpen = 'dates';
  persist();
  const sy = window.scrollY;
  renderTrip();
  window.scrollTo(0, sy);
  if (had && had !== S.startDate) chToast();
}

// The card, or nothing once every stop is done or the trip has started.
// The step the card has open, with all steps, or null when the card is not shown.
function psOpenStep() {
  if (!S.trip.length) return null;
  const dates = rdDates();
  if (dates && dates.today >= dates.first) return null;
  const steps = psSteps();
  if (steps.every((s) => s.done)) return null;
  const next = steps.find((s) => !s.done);
  return { steps, open: steps.find((s) => s.key === psOpen) || next };
}
// While the card's Days step is open, its own − / + rows are the one place to change days; the
// city cards below show the number only, so the same control is not on screen twice.
const psDaysHere = () => psOpenStep()?.open.key === 'days';
function psCardHtml() {
  const at = psOpenStep();
  if (!at) return '';
  const { steps, open } = at;
  return `<section class="ps-card" aria-label="Plan in four steps"><ol class="ps-road">${steps
    .map(
      (s, i) =>
        `<li class="${s.done ? 'done' : ''}${s === open ? ' on' : ''}"><button data-action="ps-step" data-id="${s.key}" aria-pressed="${s === open}" aria-label="${i + 1}. ${s.label}${s.done ? ', done' : ''}"><span class="ps-dot">${s.done ? icon('check') : i + 1}</span><small>${s.label}</small></button></li>`,
    )
    .join('')}</ol><div class="ps-panel">${tkStartHtml()}${psPanel(open)}</div></section>`;
}
