// Up high: the worry of a headache on the first night in Cusco, a day trip to 3,454 m from a town
// by a lake, or a child who sleeps badly in La Paz. Most people only need to know three things:
// how high they will sleep, how gently to start, and which signs mean "go down now".
//
// - Practical tab (Arriving): the card (id hi-card) for a city at 1,500 m or more, or one with a
//   sight high above it. A drawn two-lane road climbs from the city to its high sights, a tag
//   says how much most people feel it, then the first two days, "Feeling it?" and the sights up high.
// - Place sheet: a sight at 2,500 m or more says how high it is (hiPlaceHtml).
// - Ready to go: "Up high" when the trip sleeps at 2,500 m or more or goes to a sight that high.
//   The trip's road drawn by height, a hint when it climbs straight from low to high, and the
//   travel clinic question.
// - Today: the first two days in a high city lead with the easy start; a day with a high sight
//   says how high and when to turn back.
//
// Data: data/height.json cities {id: m} (every city), places {id: m} (2,000 m or more), fix
// (hand heights that win over the lookup), lower {id: words} (a lower place to sleep first),
// sources. Heights from Open-Meteo's terrain lookup (scripts/fetch-heights.mjs), rounded here.
// Advice follows the NHS and CDC pages on altitude illness (sources on the card).

const HI_START = 1500; // the card shows from here
const HI_HIGH = 2500; // where altitude sickness starts for many (NHS, CDC)
const HI_VERY = 3500;
// A sight this far above its city (or at HI_HIGH and above it) is a "trip up high".
const HI_ABOVE = 600; // "above town" from here; a sight half this above still counts as a trip up
const HI_LEVEL = [
  ['A little high', 'Stairs may leave you puffed'],
  ['High', 'Many get a headache the first nights'],
  ['Very high', 'Most people feel it'],
];

// Heights rounded the way people say them: 3,400 m, not 3,412 m.
const hiRound = (m) => (m >= 1000 ? Math.round(m / 50) * 50 : Math.round(m / 10) * 10);
const hiM = (m) => `${num(hiRound(m))} m`;
const hiLevel = (m) => (m >= HI_VERY ? 2 : m >= HI_HIGH ? 1 : m >= HI_START ? 0 : -1);

function hiCity(c) {
  return Number.isFinite(c?.height) ? c.height : null;
}
// The city's sights well above it, highest first.
function hiPlaces(c) {
  const m = hiCity(c) ?? 0;
  return (c.items || [])
    .map((x) => P[x.id])
    .filter((p) => p && hiUp(p, m))
    .sort((a, b) => b.height - a.height);
}
// Sights only: a café or market high in town is not a trip up.
function hiUp(p, cityM) {
  return (
    p?.kind === 'see' &&
    Number.isFinite(p?.height) &&
    p.height >= HI_HIGH &&
    p.height >= (cityM ?? 0) + HI_ABOVE / 2
  );
}
const hiShow = (c) => (hiCity(c) ?? 0) >= HI_START || hiPlaces(c).length > 0;

// A two-lane road climbing through the points [{name, m, hi?}], the band above 2,500 m shaded.
// Wordless at a glance: the higher the road, the more to take it slow.
function hiRoad(points, label) {
  const W = 320,
    H = 136,
    top = 26,
    bottom = 104,
    padX = 26,
    max = Math.max(4000, ...points.map((p) => p.m)) * 1.08,
    y = (m) => bottom - (Math.max(0, m) / max) * (bottom - top),
    x = (i) => (points.length < 2 ? W / 2 : padX + (i * (W - padX * 2)) / (points.length - 1)),
    pts = points.map((p, i) => [x(i), y(p.m)]),
    path = pts.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`).join(' '),
    band = y(HI_HIGH);
  // A soft ridge behind the road: the hills the road climbs into.
  // "2,500 m" sits at the end where the road is furthest from the line, on the far side of it.
  const ends = [pts[0], pts.at(-1)].map(([, b]) => b),
    right = Math.abs(ends[1] - band) >= Math.abs(ends[0] - band),
    roadY = ends[right ? 1 : 0],
    bandY = roadY > band ? band - 5 : band + 13;
  const ridge = `M0 ${bottom} ${pts.map(([a, b]) => `L${a.toFixed(1)} ${(b - 8).toFixed(1)}`).join(' ')} L${W} ${bottom} Z`;
  const dots = pts
    .map(([a, b], i) => {
      const p = points[i],
        anchor =
          i === 0 && points.length > 1 ? 'start' : i === points.length - 1 && i ? 'end' : 'middle',
        dx = anchor === 'start' ? -6 : anchor === 'end' ? 6 : 0,
        // The road climbs away to the right: the height goes under the dot, clear of the road.
        below = i < points.length - 1 && points[i + 1].m > p.m && b < bottom - 4;
      return `<g class="hi-dot${p.m >= HI_HIGH ? ' up' : ''}"><circle cx="${a.toFixed(1)}" cy="${b.toFixed(1)}" r="5"/><text x="${(a + dx).toFixed(1)}" y="${(below ? b + 20 : b - 12).toFixed(1)}" text-anchor="${anchor}">${esc(hiM(p.m))}</text><text class="hi-name" x="${(a + dx).toFixed(1)}" y="${H - 6}" text-anchor="${anchor}">${esc(p.short || p.name)}</text></g>`;
    })
    .join('');
  return `<svg class="hi-road" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}"><path class="hi-ridge" d="${ridge}"/><line class="hi-line" x1="0" x2="${W}" y1="${band.toFixed(1)}" y2="${band.toFixed(1)}"/><text class="hi-bandword" x="${right ? W : 0}" y="${bandY.toFixed(1)}" text-anchor="${right ? 'end' : 'start'}">${esc(hiM(HI_HIGH))}</text><line class="hi-sea" x1="0" x2="${W}" y1="${bottom}" y2="${bottom}"/><path class="hi-lane" d="${path}"/><path class="hi-mid" d="${path}"/>${dots}</svg>`;
}
// Short names under the road, so four or five fit on a phone.
const hiShort = (name) => (name.length > 14 ? name.split(/[\s,(/-]/)[0] : name);

const hiTip = (ic, words) => `<p class="mv-tip">${icon(ic)}<span>${words}</span></p>`;

// The first two days, the same everywhere; how many lines depends on the height.
function hiStartTips(c, m) {
  const lv = hiLevel(m),
    lower = HEIGHT_LOWER[c.id];
  return [
    lower && lv >= 1 && hiTip('pin', `Sleep lower first: ${esc(lower)}`),
    hiTip(
      'walk',
      lv >= 1 ? 'Day 1: slow walks, no big climbs' : 'Take stairs and hills slowly at first',
    ),
    hiTip('drop', lv >= 1 ? 'Water often; no alcohol the first night' : 'Drink water often'),
    lv >= 1 && hiTip('food', 'Light meals: soup, rice, bread'),
    hiTip(
      'sun',
      lv >= 1
        ? 'Strong sun, cold nights: hat and a warm layer'
        : 'The sun burns faster: hat and sunscreen',
    ),
  ]
    .filter(Boolean)
    .join('');
}

// "Feeling it?": what's normal and what to do, then the signs that mean go down now.
function hiFeelHtml(c, open = false) {
  return `<details class="help-fold hi-feel"${open ? ' open' : ''}><summary>${icon('health')}<span>Feeling it?</span>${icon('down')}</summary><div class="help-body"><p class="hi-say">Headache, short of breath, poor sleep, not hungry: common at first.</p>${hiTip('bench', 'Rest, drink water, tell your group')}${hiTip('ban', 'Don’t go higher until it passes')}${hiTip('arrow', 'Worse, or not better after a day: go down 300–1,000 m')}<div class="hi-now"><p><b>Go down now and get help</b></p><ul class="hi-signs"><li>${icon('lungs')}Breathless sitting still</li><li>${icon('walk')}Wobbly walking</li><li>${icon('info')}Confused or very drowsy</li><li>${icon('chat')}Cough with frothy spit</li><li>${icon('lungs')}Blue or grey lips</li></ul><button type="button" class="btn light small" data-action="help" data-id="${c.id}">${icon('shield')} Something wrong?</button></div></div></details>`;
}

function hiPlaceRow(p, cityM) {
  // "above town" only says something new when the town itself is up a hill.
  const above = p.height - cityM >= HI_ABOVE && cityM >= 300;
  return `<li><button type="button" class="ez-row" data-action="place" data-id="${p.id}"><span class="ez-pic">${photoTag(p.id, '', true, true)}</span><span class="ez-words"><b>${esc(p.name)}</b><small>${hiM(p.height)}${above ? ` · ${hiM(p.height - cityM)} above town` : ''}</small>${cityM >= HI_HIGH ? `<small class="ez-way">${icon('arrow')}Go after 2–3 days here</small>` : ''}</span></button></li>`;
}

// The card on the Practical tab.
function highHtml(c) {
  if (!hiShow(c)) return '';
  const m = hiCity(c) ?? 0,
    lv = hiLevel(m),
    ups = hiPlaces(c),
    road = [
      { name: c.name, short: hiShort(c.name), m },
      ...ups
        .slice(0, 3)
        .reverse()
        .map((p) => ({ name: p.name, short: hiShort(p.name), m: p.height })),
    ].filter(Boolean);
  const tag =
    lv >= 0
      ? `<li class="en-tag hi-l${lv}">${icon('peak')}<small>You sleep at</small><b>${hiM(m)}</b>${qgMeter(lv + 1, 3, `${HI_LEVEL[lv][0]}: ${lv + 1} of 3`)}</li><li class="en-tag">${icon('lungs')}<small>${HI_LEVEL[lv][0]}</small><b>${HI_LEVEL[lv][1]}</b></li>`
      : `<li class="en-tag">${icon('peak')}<small>Highest trip</small><b>${hiM(ups[0].height)}</b>${qgMeter(hiLevel(ups[0].height) + 1, 3, 'How high')}</li><li class="en-tag">${icon('lungs')}<small>Up for a day</small><b>Most feel fine; go slow</b></li>`;
  const lowTrip = lv < 0;
  const clinic =
    lv >= 1 ? hiTip('health', 'Ask a travel clinic about medicine that helps you adjust') : '';
  const srcs = (typeof HEIGHT_SRC !== 'undefined' ? HEIGHT_SRC : []).map((s) =>
    external(s.url, esc(s.title) + ' ↗'),
  );
  return `<section class="highcard" id="hi-card" aria-labelledby="hi-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('peak')}</span><div><h3 id="hi-h-${c.id}">Up high</h3><p>${lowTrip ? 'Trips up high from here' : 'How the height may feel'}</p></div></header>${hiRoad(road, `${c.name} ${hiM(m)}${ups.length ? `, up to ${hiM(ups[0].height)}` : ''}`)}<ul class="en-tiles hi-tags">${tag}</ul><h4 class="mv-sub">${lowTrip ? 'Going up for the day' : 'Your first two days'}</h4>${lowTrip ? hiTip('walk', 'Walk slowly up top; you’ll puff sooner') + hiTip('drop', 'Drink water') + hiTip('sun', 'Hat and sunscreen: the sun burns faster') + hiTip('arrow', 'Dizzy or a bad headache: come back down') : hiStartTips(c, m) + clinic}${lowTrip ? '' : hiFeelHtml(c)}${ups.length ? `<details class="help-fold ez-fold"${lowTrip ? ' open' : ''}><summary>${icon('peak')}<span>Sights up high (${ups.length})</span>${icon('down')}</summary><ul class="ez-rows">${ups.map((p) => hiPlaceRow(p, m)).join('')}</ul></details>` : ''}<p class="mv-fine">${['Heights are rough. Not medical advice', ...srcs].join(' · ')}</p></section>`;
}

// The tile's one fact on the Practical board.
function hiFact(c) {
  if (!hiShow(c)) return '';
  const m = hiCity(c) ?? 0,
    lv = hiLevel(m);
  if (lv < 0) {
    const p = hiPlaces(c)[0];
    return prLines(`${esc(hiShort(p.name))}: ${hiM(p.height)}`, 'Up for a day');
  }
  return prLines(hiM(m), lv >= 1 ? 'Go slow on day 1' : HI_LEVEL[0][1]);
}

// Place sheet: how high a high sight is.
function hiPlaceHtml(p) {
  if (!Number.isFinite(p?.height) || p.height < HI_HIGH) return '';
  const c = C[p.cityId],
    cm = hiCity(c),
    lv = hiLevel(p.height);
  const say =
    cm != null && cm >= HI_HIGH
      ? 'Easier after 2–3 days in town'
      : lv >= 2
        ? 'Walk slowly; dizzy or a bad headache: come down'
        : 'You may puff on stairs';
  return `<a class="ez-place hi-place hi-l${lv}" href="#/city/${p.cityId}?tab=arrival&card=high"><span class="ez-ico" aria-hidden="true">${icon('peak')}</span><span><small>Up high</small><b>${hiM(p.height)}</b><span class="ez-way">${icon('arrow')}${esc(say)}</span></span></a>`;
}

// The trip's cities in order, each stay once in a row, with their heights.
function hiTripPoints() {
  const out = [];
  for (const id of S.trip) {
    const c = C[id];
    if (!c || hiCity(c) == null || out.at(-1)?.id === id) continue;
    out.push({ id, name: c.name, short: hiShort(c.name), m: hiCity(c) });
  }
  return out;
}

// Ready to go: "Up high" when the trip sleeps high or visits a sight that high.
function hiReadyRow() {
  const pts = hiTripPoints();
  if (!pts.length) return null;
  const highs = pts.filter((p) => p.m >= HI_HIGH),
    days = typeof rdDayList === 'function' ? rdDayList() : [],
    trips = [
      ...new Map(
        days
          .flatMap((d) => (d.items || []).map((p) => [p, d.city]))
          .filter(([p, c]) => hiUp(P[p.id] || p, hiCity(c)))
          .map(([p]) => [p.id, P[p.id] || p]),
      ).values(),
    ];
  if (!highs.length && !trips.length) return null;
  const top = highs.length ? highs.reduce((a, b) => (b.m > a.m ? b : a)) : null;
  // Straight up: a stay at 2,800 m or more right after one under 1,500 m (or as the first stop,
  // since most trips start from a low home).
  const jumps = pts
    .map((p, i) => ({ p, from: pts[i - 1] }))
    .filter(({ p, from }) => p.m >= 2800 && (!from || from.m < HI_START));
  const lines = [
    ...jumps.map(({ p, from }) => {
      const lower = HEIGHT_LOWER[p.id];
      return hiTip(
        'peak',
        `<b>${esc(p.name)}</b> ${lower ? `Straight up${from ? ` from ${esc(from.name)}` : ''}. Sleep lower first: ${esc(lower)}` : `Straight up${from ? ` from ${esc(from.name)}` : ''}: plan an easy day 1`}`,
      );
    }),
    ...highs
      .filter((p) => !jumps.some((j) => j.p.id === p.id))
      .map((p) => hiTip('peak', `<b>${esc(p.name)}</b> ${hiM(p.m)}: an easy first day`)),
    ...trips
      .slice(0, 3)
      .map((p) =>
        hiTip('arrow', `<b>${esc(p.name)}</b> ${hiM(p.height)}: walk slowly, come down if dizzy`),
      ),
    top && top.m >= 2800
      ? hiTip('health', 'Ask a travel clinic about medicine that helps you adjust')
      : '',
  ].join('');
  const road =
    pts.length > 1 ? hiRoad(pts.length > 6 ? hiThin(pts) : pts, 'This trip by height') : '';
  return {
    id: 'high',
    ico: 'peak',
    title: 'Up high',
    short: top
      ? `${hiShort(top.name)} ${hiM(top.m)}: go slow on day 1`
      : `${hiShort(trips[0].name)} ${hiM(trips[0].height)} for a day`,
    more: `${road}${lines}<a class="inline-link" href="#/city/${(top || { id: trips[0].cityId }).id}?tab=arrival&card=high">How the height may feel</a>`,
  };
}
// Six stops fit under the road on a phone: keep the first, the last and the highest.
function hiThin(pts) {
  const keep = new Set([0, pts.length - 1]);
  [...pts.keys()].sort((a, b) => pts[b].m - pts[a].m).forEach((i) => keep.size < 6 && keep.add(i));
  return pts.filter((_, i) => keep.has(i));
}

// Today: how many days the trip has been in this city, counting today as 1.
function hiDayHere(i) {
  const list = rdDayList(),
    here = list[i];
  if (!here || here.to) return 0;
  let n = 1;
  for (let j = i - 1; j >= 0 && !list[j].to && list[j].city.id === here.city.id; j--) n++;
  return n;
}
// The easy start on the first two days in a high city, and today's high sights.
function hiTodayHtml(here, d, i) {
  // The day you come up from lower down: tonight is the one to take slowly.
  if (d.to) {
    const top = hiCity(here);
    return top != null && top >= HI_HIGH && (hiCity(d.city) ?? 0) < HI_HIGH
      ? `<a class="rd-line hi-today" href="#/city/${here.id}?tab=arrival&card=high">${icon('peak')}<span><b>Up to ${hiM(top)} today</b><small>Slow walks, water, no alcohol tonight</small></span></a>`
      : '';
  }
  const m = hiCity(here),
    n = hiDayHere(i),
    ups = (d.items || []).map((p) => P[p.id] || p).filter((p) => hiUp(p, m));
  const start =
    m != null && m >= HI_HIGH && n && n <= 2
      ? `<a class="rd-line hi-today" href="#/city/${here.id}?tab=arrival&card=high">${icon('peak')}<span><b>Day ${n} at ${hiM(m)}</b><small>${n === 1 ? 'Slow walks, water, no alcohol tonight' : 'Still easy: rest if your head aches'}</small></span></a>`
      : '';
  const trips = ups
    .map(
      (p) =>
        `<button type="button" class="rd-line hi-today" data-action="place" data-id="${p.id}">${icon('peak')}<span><b>${esc(p.name)} ${hiM(p.height)}</b><small>Walk slowly; dizzy or a bad headache: come down</small></span></button>`,
    )
    .join('');
  return start || trips ? `<div class="hi-todaybox">${start}${trips}</div>` : '';
}
// Lead with it on the first two days high, or on a day with a high sight in the morning.
function hiTodayNow(here, d, i, am) {
  const m = hiCity(here);
  return (
    (m != null && m >= HI_HIGH && hiDayHere(i) <= 2) ||
    (am && /data-action="place"/.test(hiTodayHtml(here, d, i)))
  );
}
