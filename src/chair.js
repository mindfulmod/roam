// A traveller who uses a wheelchair (S.chair). The worry is not effort but doors: one flight of
// steps, one lift out of order or one train space not booked ends the day. So with it on:
// - Days leave out sights with no way in without steps, and say which (whLeftHtml): nothing goes
//   missing in silence. A sight you saved yourself stays, with its mark.
// - Every stop says its way in, or that we don't know it (whStopPill). Never a guess.
// - Rides follow the city: buses with ramps where the metro has stairs (around.js mvLeg).
// - Ready to go: flying with the chair, the wheelchair space on each train, ways in still to ask
//   about, and what to ask of a room.
// - Today: the taxi that takes a chair, and what the city's own page says about lifts.
// It does not make days shorter or slower: that is Gentle days (src/gentle.js), a separate choice.
//
// Set in Trip settings, on the Easy on the legs card, or by asking for it in plain words ("a week in
// spain with a wheelchair", src/wishes.js). It stays with the plan on this device.
//
// Data: data/chair.json, only from the sight's, operator's or city's own page: places as p.chair
// (MORE_ITEM), cities as c.chair (CITY_DETAIL), trains and flying as CHAIR. It wins over what mappers
// say (p.step, src/stepfree.js).

const whHost = (url) => new URL(url).hostname.replace(/^www\./, '');
const whTel = (t) => `<a class="wh-tel" href="tel:${t.replace(/\s/g, '')}">${esc(t)}</a>`;
// The pages a train's rules came from. A railway with no number to ring from abroad has none here.
const whPages = (t) =>
  [t.book, t.url]
    .filter(Boolean)
    .map((u) => external(u, `${esc(whHost(u))} ↗`))
    .join(' · ');
const whRow = (ico, title, text) =>
  `<li>${icon(ico)}<span><b>${title}</b>${text ? `<small>${text}</small>` : ''}</span></li>`;

function whSet(on) {
  S.chair = Boolean(on);
  persist();
  gkKeep('pace', true);
}

// Place sheet: the way in from the sight's own page.
function whPlaceHtml(p) {
  const w = p?.chair;
  if (!w)
    return S.chair && !p?.step
      ? `<div class="wc-place wh-ask"><span class="wc-ico" aria-hidden="true">${icon('wheel')}</span><span><b>Way in not known</b><small>We found nothing we trust. Ask them before you go.</small></span></div>`
      : '';
  return `<div class="wc-place wc-l${w.level}"><span class="wc-ico" aria-hidden="true">${icon(w.level ? 'wheel' : 'stairs')}</span><span><b>${WC_WORDS[w.level]}</b><span>${esc(w.way)}</span>${w.no ? `<small>${esc(w.no)}</small>` : ''}${w.loo ? `<small class="wc-loo">${icon('check')}Accessible toilet</small>` : ''}${w.free ? `<small class="wc-loo">${icon('ticket')}${esc(w.free)}, with proof</small>` : ''}<small class="wc-src">From ${external(w.url, `${esc(whHost(w.url))} ↗`)} · ${esc(CHAIR.checked)}</small></span></div>`;
}

// Day plan: every stop says what is known of its way in.
function whStopPill(p) {
  if (!S.chair) return '';
  const lv = whLevel(P[p.id] || p),
    loo = P[p.id]?.chair?.loo || P[p.id]?.step?.[1];
  return lv == null
    ? `<span class="pill wc-pill wc-l0">${icon('info')}Way in not known</span>`
    : `<span class="pill wc-pill wc-l${lv}">${icon(lv ? 'wheel' : 'stairs')}${WC_SHORT[lv]}${loo ? ' · toilet' : ''}</span>`;
}
const whLink = (p) =>
  `<button class="inline-link" data-action="place" data-id="${esc(p.id)}">${esc(p.name)}</button>`;
// Above the days: how they were planned, and what was left out because of steps.
function whPaceHtml() {
  if (!whAlong()) return '';
  const out = S.trip
    .filter((id) => !hasSaved(C[id]))
    .flatMap((id) => C[id].items.map((x) => P[x.id]).filter((p) => whLevel(p) === 0));
  return `<div class="wh-pace"><p>${icon('wheel')}<span>Planned around step-free ways in</span></p>${out.length ? `<details class="wh-out" data-keep="wh-out"><summary>${out.length} left out: steps at the way in${icon('down')}</summary><p>${out.map(whLink).join(' · ')}</p></details>` : ''}</div>`;
}

// The city's own part of the Easy on the legs card: from the airport, day to day, a taxi.
function whTaxiHtml(t) {
  return whRow('taxi', esc(t.name), `${esc(t.how)}${t.tel ? ` · ${whTel(t.tel)}` : ''}`);
}
function whCityHtml(c) {
  const w = c.chair;
  if (!w)
    return S.chair
      ? `<h4 class="mv-sub">With a wheelchair</h4><p class="mv-tip">${icon('info')}<span>We haven’t checked ${esc(c.name)}’s airport ride and taxis yet. Your stay or the city’s tourist office will know.</span></p>`
      : '';
  const links = [...new Set([w.air[2], ...w.src])];
  return `<h4 class="mv-sub">With a wheelchair</h4><ul class="wh-list">${whRow(w.air[0], 'From the airport', esc(w.air[1]))}${w.ride.map(([i, t]) => whRow(i, i === 'lift' ? 'Trains' : 'Buses', esc(t))).join('')}${whTaxiHtml(w.taxi)}</ul><p class="wc-fine">Checked ${esc(CHAIR.checked)} · ${links.map((u) => external(u, `${esc(whHost(u))} ↗`)).join(' · ')}</p>`;
}
// On the legs card, when the city is on the trip.
function whSetHtml(c) {
  if (!S.trip.includes(c.id)) return '';
  return `<div class="kd-along gn-along" role="group" aria-label="A wheelchair on this trip"><span>${icon('wheel')}Travelling with a wheelchair?</span><button type="button" class="kd-set wh-set" data-action="wh-set" aria-pressed="${Boolean(S.chair)}">Plan around it</button></div>`;
}

// Today: one line for the way about, one for a taxi that takes the chair. The help that has to be
// asked for ahead comes first while there is still time: a train tomorrow, the flight home in three days.
function whTodayHtml(c, i) {
  if (!S.chair) return '';
  const list = rdDayList(),
    day = list[i],
    next = list[i + 1],
    w = c.chair,
    rows = [];
  if (day?.to) return whMoveHtml(day.city, day.to);
  if (next?.to) {
    const t = CHAIR.trains[`${next.city.id}>${next.to.id}`];
    if (t)
      rows.push(
        whRow(
          'train',
          `${esc(t.name)} tomorrow`,
          t.tel ? `Ask for help today · ${whTel(t.tel)}` : 'Come early: staff bring the ramp',
        ),
      );
  }
  const left = list.length - 1 - i,
    fly = w?.fly;
  if (fly && left <= 3)
    rows.push(
      whRow(
        'plane',
        left ? 'Flying home soon' : 'Flying home',
        `${esc(fly.how)} · ${whTel(fly.tel)}`,
      ),
    );
  if (w) {
    const lift = w.ride.find(([k]) => k === (w.by === 'bus' ? 'bus' : 'lift')) || w.ride[0];
    rows.push(whRow(lift[0], esc(lift[1]), ''), whTaxiHtml(w.taxi));
  }
  return rows.length ? `<ul class="wh-list wh-today">${rows.join('')}</ul>` : '';
}
// A day on the move: when to be there for the ramp, and who to ring if nobody comes.
function whMoveHtml(a, b) {
  const t = CHAIR.trains[`${a.id}>${b.id}`],
    row = t
      ? whRow(
          'wheel',
          t.gate ? `Be there ${t.gate} min before, for the ramp` : 'Come early, for the ramp',
          t.tel ? `${esc(t.name)} help · ${whTel(t.tel)}` : `${esc(t.name)}: ask at the gates`,
        )
      : tvBy(a, b) === 'flight'
        ? whRow(
            'shield',
            'Look the chair over before you leave the airport',
            'Broken or missing? Say so there',
          )
        : '';
  if (!row && !b.chair) return '';
  return `<ul class="wh-list wh-today">${row}${b.chair ? whTaxiHtml(b.chair.taxi) : ''}</ul>`;
}

// ---------------------------------------------------------------- Ready to go
// A chair in the hold. The rules said are Canada's (its Transportation Agency), so the last row says so.
function whFlyRow() {
  if (!S.chair) return null;
  const last = tripEnd(),
    fly = last?.chair?.fly,
    rows = [
      ['phone', 'Tell the airline when you book', 'At the latest 48 hours before. It flies free'],
      [
        'pencil',
        'Have its size, weight and battery type',
        'Some lithium batteries are refused: ask now',
      ],
      ['camera', 'Take a photo, tape on a note', 'Where to lift it, how the brakes let go'],
      ['receipt', 'Say what it’s worth', 'Ask for a “special declaration”, before it is loaded'],
      [
        'shield',
        'Broken or missing? Say so before you leave the airport',
        'Canada’s rules: they lend you one, and pay to fix or replace yours',
      ],
    ];
  return {
    id: 'chairfly',
    ico: 'wheel',
    title: 'Fly with the wheelchair',
    short: 'Tell the airline when you book',
    more: `<ul class="wh-list">${rows.map(([i, t, x]) => whRow(i, esc(t), esc(x))).join('')}${fly ? whRow('plane', 'Flying home', `${esc(fly.how)} · ${whTel(fly.tel)}`) : ''}</ul><p class="mv-fine">${[external(CHAIR.air.ask, 'Before you fly ↗'), external(CHAIR.air.url, 'If it’s damaged ↗'), fly && external(fly.url, `${esc(whHost(fly.url))} ↗`)].filter(Boolean).join(' · ')} · checked ${esc(CHAIR.checked)}</p>`,
  };
}
// Each train of the trip has a few wheelchair spaces, and they go first.
function whTrains() {
  return S.trip
    .slice(1)
    .map((id, i) => [C[S.trip[i]], C[id]])
    .filter(([a, b]) => !tvDrive(a, b) && tvBy(a, b) !== 'flight' && tvWord(a, b) === 'train');
}
function whTrainRow() {
  const legs = S.chair ? whTrains() : [];
  if (!legs.length) return null;
  const known = ([a, b]) => CHAIR.trains[`${a.id}>${b.id}`],
    helps = new Set();
  const more = legs
    .map((l) => {
      const [a, b] = l,
        t = known(l),
        road = `${esc(shortName(a))} → ${esc(shortName(b))}`;
      if (t)
        return `<h4 class="mv-sub">${road} · ${esc(t.name)}</h4><ul class="wh-list">${t.rows.map(([i, x, y]) => whRow(i, esc(x), esc(y))).join('')}${whRow(t.tel ? 'phone' : 'info', t.tel ? whTel(t.tel) : 'From the railway', whPages(t))}</ul>`;
      const h = [...new Set([a.country, b.country])].filter((k) => SENIOR.help[k] && !helps.has(k));
      h.forEach((k) => helps.add(k));
      return `<h4 class="mv-sub">${road}</h4><ul class="wh-list">${whRow('info', 'Not checked by us', 'Ask the railway for its wheelchair space before you buy')}${h
        .map((k) => {
          const x = SENIOR.help[k];
          return whRow(
            'friends',
            `${esc(x.name)}, ${esc(k)}`,
            `Help on board: ask ${esc(x.when)}${x.tel ? ` · ${whTel(x.tel)}` : ''} · ${external(x.url, `${esc(whHost(x.url))} ↗`)}`,
          );
        })
        .join('')}</ul>`;
    })
    .join('');
  return {
    id: 'chairtrain',
    ico: 'train',
    title: 'Wheelchair space on the train',
    short: legs.length > 1 ? `${legs.length} trains, book these first` : 'Book this first',
    more,
  };
}
// The sights on the plan: what is known, and who is left to ask.
function whWaysRow() {
  if (!S.chair) return null;
  const seen = new Set(),
    all = rdDayList()
      .flatMap((d) => d.items || [])
      .map((p) => P[p.id] || p)
      .filter((p) => !seen.has(p.id) && seen.add(p.id)),
    ask = all.filter((p) => whLevel(p) == null),
    maps = all.filter((p) => !p.chair && p.step),
    free = all.filter((p) => p.chair?.free),
    row = (ico, name, list) => (list.length ? whRow(ico, name, list.map(whLink).join(' · ')) : '');
  if (!all.length) return null;
  return {
    id: 'chairways',
    ico: 'wheel',
    title: 'Ways in',
    short: ask.length
      ? `${ask.length} of ${all.length} places to ask`
      : maps.length
        ? 'All on record'
        : 'All checked',
    more: `<ul class="wh-list">${row('chat', 'Not known: ask them', ask)}${row('map', 'From map volunteers: ask to be sure', maps)}${row('ticket', 'Free or less, with proof of disability', free)}</ul>${ask.length + maps.length ? `<button type="button" class="btn light small" data-action="wh-ask" data-id="place">${icon('share')} Copy a question to send</button>` : ''}`,
  };
}
const whReadyRows = () => [whFlyRow(), whTrainRow(), whWaysRow()].filter(Boolean);

// Before you book a room (gnRoomHtml in src/gentle.js, src/room.js).
const whRoomRows = () => [
  ['wheel', 'No steps from the street to the room'],
  ['lift', 'A lift the chair fits in'],
  ['key', 'Door widths, in centimetres'],
  ['drop', 'A roll-in shower and a seat'],
];
const whRoomHtml = () =>
  `<ul class="wh-list">${whRoomRows()
    .map(([i, t]) => whRow(i, esc(t), ''))
    .join(
      '',
    )}</ul><button type="button" class="btn light small" data-action="wh-ask" data-id="room">${icon('share')} Copy these to send a hotel</button>`;
const WH_ASK = {
  room: 'Hello. One of us uses a wheelchair. Before we book, could you tell us:\n- Is there a way from the street to the room with no steps at all?\n- How wide and deep is the lift?\n- How wide are the room and bathroom doors, in centimetres?\n- Is the shower roll-in, with a seat and grab bars?\nA photo of the bathroom would help a lot. Thank you.',
  place:
    'Hello. One of us uses a wheelchair and we would love to visit. Is there a way in with no steps, and which door is it? Do you have an accessible toilet? Thank you.',
};

// The packing list (src/pack.js).
function whPackRows() {
  if (!S.chair) return [];
  return [
    {
      id: 'wh-proof',
      ico: 'card',
      title: 'Proof of disability, for free or cheaper tickets',
      why: [],
    },
    { id: 'wh-tools', ico: 'wheel', title: 'Chair tools and a patch kit', why: [] },
    { id: 'wh-charge', ico: 'plug', title: 'Chair charger that says 100–240 V', why: [] },
  ];
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="wh-"]');
  if (!b) return;
  const { action, id } = b.dataset;
  if (action === 'wh-ask') sfSend(WH_ASK[id], 'Copied. Paste it into an email.');
  else if (action === 'wh-set') {
    whSet(!S.chair);
    for (const x of $$('.wh-set')) x.setAttribute('aria-pressed', String(S.chair));
    toast(S.chair ? 'Your plan now looks for step-free ways in.' : 'Back to the usual plan.');
  }
});
