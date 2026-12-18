// The start of a trip: "where do I even start?" is the first wall people hit (decision overload,
// fear of booking in the wrong order). Four stops on a little road at the top of a planned trip:
// Cities, Days, Dates, Book. One step is open at a time; each needs one tap. Book lists what to
// book in a calm order, each with when: flights, then stays, then must-book sights, then trains.
// Gone once every stop is done (Ready to go takes over), and never shown once the trip starts.
// Ticks live in S.checklist: pl-days, rd-flights, rd-stays, rd-book, pl-trains.
let psOpen = null;

const psDone = (id) => S.checklist.includes(id);

function psSteps() {
  const stays = S.trip.filter((id) => C[id]).every((id) => S.stays[id]) || psDone('rd-stays'),
    must = rdDayList()
      .flatMap((d) => d.items || [])
      .filter(rdMust),
    trains = S.trip
      .slice(1)
      .some((id, i) => /train|rail|shinkansen|bus|ferry/i.test(leg(C[S.trip[i]], C[id]).mode)),
    book = [
      ['rd-flights', 'plane', 'Flights', '2–3 months before'],
      ['rd-stays', 'moon', 'Stays', 'Right after flights', stays],
      must.length && [
        'rd-book',
        'calendar',
        must.length === 1 ? must[0].name : `${must.length} must-book`,
        'When tickets open',
      ],
      trains && ['pl-trains', 'train', 'Trains', 'A few weeks before'],
    ]
      .filter(Boolean)
      .map(([id, ico, label, when, auto]) => ({ id, ico, label, when, done: auto || psDone(id) }));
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
        return `<li><b>${esc(c.name)}</b><span class="ps-step"><button class="iconbtn" data-action="days" data-id="${id}" data-dir="-1" aria-label="Fewer days in ${esc(c.name)}">−</button><span>${n}</span><button class="iconbtn" data-action="days" data-id="${id}" data-dir="1" aria-label="More days in ${esc(c.name)}">+</button></span>${psOut(id)}${n !== c.days ? `<small>${c.days} suits most</small>` : `<small>${icon('check')}Suits most</small>`}</li>`;
      })
      .join('');
    const move = transferDays();
    return `<ul class="ps-days">${rows}</ul><p class="ps-line">${icon('route')}${totalDays() + move} days${move ? ` · ${move} on the move` : ''}</p><button class="btn small" data-action="ps-ok" data-id="pl-days">${icon('check')} Looks good</button>`;
  }
  if (st.key === 'dates')
    return `<label class="ps-date">${icon('calendar')}<span>First day</span><input type="date" id="plan-date" value="${esc(S.startDate)}" min="${tlToday()}"></label>`;
  const from = budgetOrigin()?.name,
    to = C[S.trip[0]]?.name,
    flights = `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights${from ? ' from ' + from : ''} to ${to}${S.startDate ? ' on ' + S.startDate : ''}`)}`;
  return `<ol class="ps-book">${st.book
    .map(
      (b) =>
        `<li class="${b.done ? 'done' : ''}"><label class="tick rd-tick"><input type="checkbox" data-checklist="${b.id}" aria-label="${esc(b.label)} booked" ${b.done ? 'checked' : ''}><span aria-hidden="true">${icon('check')}</span></label>${icon(b.ico)}<span class="ps-what"><b>${esc(b.label)}</b><small>${esc(bwWhen(b.id) || b.when)}</small></span>${
          b.id === 'rd-flights'
            ? external(
                flights,
                `${icon('search')}<span class="sr-only">Search flights</span>`,
                'iconbtn',
              )
            : b.id === 'rd-stays' && STAY_CITIES.has(S.trip[0])
              ? `<button class="iconbtn" data-action="ws-jump" data-id="${S.trip.find((id) => !S.stays[id]) || S.trip[0]}" aria-label="Which area to stay in">${icon('pin')}</button>`
              : b.id === 'rd-book' && st.must[0]
                ? `<button class="iconbtn" data-action="place" data-id="${st.must[0].id}" aria-label="Open ${esc(st.must[0].name)}">${icon('arrow')}</button>`
                : ''
        }</li>`,
    )
    .join('')}</ol>${bwExtraHtml()}`;
}

// The card, or nothing once every stop is done or the trip has started.
function psCardHtml() {
  if (!S.trip.length) return '';
  const dates = rdDates();
  if (dates && dates.today >= dates.first) return '';
  const steps = psSteps();
  if (steps.every((s) => s.done)) return '';
  const next = steps.find((s) => !s.done),
    open = steps.find((s) => s.key === psOpen) || next;
  return `<section class="ps-card" aria-label="Plan in four steps"><ol class="ps-road">${steps
    .map(
      (s, i) =>
        `<li class="${s.done ? 'done' : ''}${s === open ? ' on' : ''}"><button data-action="ps-step" data-id="${s.key}" aria-pressed="${s === open}" aria-label="${i + 1}. ${s.label}${s.done ? ', done' : ''}"><span class="ps-dot">${s.done ? icon('check') : i + 1}</span><small>${s.label}</small></button></li>`,
    )
    .join('')}</ol><div class="ps-panel">${psPanel(open)}</div></section>`;
}
