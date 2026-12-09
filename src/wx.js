// Hot or stormy days: what the weather usually does each month, and what to do on the day.
// Heat and storms are the weather worries that change a trip, not just a coat: heat stroke in a
// Japanese August, a typhoon that stops the Shinkansen, a rainy season that turns every day grey.
// People cope far better when they know ahead what to expect and have a plan B ready, so:
//   - a 12-month strip per city (heat, rainy season, storm season, usual high) on the Practical
//     tab, and the trip's months marked on it in the trip's own sheet
//   - "A very hot day", "Rainy season days", "Typhoon day": a few short steps each, the country's
//     own alert service and train rules, and the city's places under a roof as cool swaps
//   - Ready to go row before the trip, and one chip in Today on a hot or stormy-season day
// Data: data/wx.json (seasons by month per country, city over country, merged into c.wx by
// build.mjs) and data/climate.json (heat, from highs and humidity). Usual seasons, not forecasts.

const WX_M = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const WX_STORM = {
  typhoon: ['Typhoon', 'Typhoon season', 'A typhoon day'],
  hurricane: ['Hurricane', 'Hurricane season', 'A hurricane day'],
  cyclone: ['Cyclone', 'Cyclone season', 'A cyclone day'],
  flash: ['Flash floods', 'Flash flood season', 'A stormy afternoon'],
};
const WX_SWAPS = 6; // cool places shown in a fold

// 0 fine, 1 hot (heat stroke possible in the sun), 2 very hot (dangerous at midday).
// Highs from reanalysis run a little warm in dry places and cool in sticky ones, so humid heat
// counts sooner than dry heat.
function wxHeat(c, m0) {
  const w = c?.climate;
  if (!w) return 0;
  const hi = w.hi[m0],
    rh = w.rh?.[m0] || 0;
  if (hi >= 38 || (hi >= 34 && rh >= 65)) return 2;
  if (hi >= 33 || (hi >= 30 && rh >= 70)) return 1;
  return 0;
}

// What a month (1-12) usually brings in a city.
function wxMonth(c, m) {
  const x = c?.wx || {},
    storm = x.storm?.m.includes(m) ? x.storm.kind : null;
  return {
    m,
    heat: wxHeat(c, m - 1),
    wet: x.wet?.m.includes(m) ? x.wet.name : null,
    storm,
    peak: Boolean(storm && x.storm.peak?.includes(m)),
    hi: c?.climate?.hi[m - 1],
  };
}
const wxAny = (d) => d.heat || d.wet || d.storm;

// The strip: twelve small cells, the trip's months lit.
function wxCell(c, m, on, word = false) {
  const d = wxMonth(c, m),
    ico = d.storm ? 'storm' : d.heat ? 'thermo' : d.wet ? 'umbrella' : '',
    say = [
      PK_MONTH[m - 1],
      d.hi != null && `highs about ${d.hi}°C`,
      d.heat === 2 ? 'very hot' : d.heat ? 'hot' : '',
      d.wet && d.wet.toLowerCase(),
      d.storm && (d.peak ? 'peak ' : '') + WX_STORM[d.storm][1].toLowerCase(),
    ]
      .filter(Boolean)
      .join(', ');
  const cls = [
    'wx-cell',
    on && 'on',
    d.storm && (d.peak ? 'storm peak' : 'storm'),
    d.heat && `heat h${d.heat}`,
    d.wet && 'wet',
  ]
    .filter(Boolean)
    .join(' ');
  return `<li class="${cls}" aria-label="${esc(say)}"><small aria-hidden="true">${word ? PK_MONTH[m - 1] : WX_M[m - 1]}</small><span class="wx-mark" aria-hidden="true">${ico ? icon(ico) : ''}</span><b aria-hidden="true">${d.hi ?? ''}<i>°</i></b></li>`;
}
function wxStrip(c, months = new Set(), only = false) {
  const ms = only ? [...months] : WX_M.map((_, i) => i + 1);
  return `<ol class="wx-strip${only ? ' only' : ''}" aria-label="${esc(c.name)} month by month">${ms.map((m) => wxCell(c, m, !only && months.has(m), only)).join('')}</ol>`;
}
// The kinds a strip shows, as a small key.
function wxKey(stops) {
  const all = stops.flatMap(({ c, months }) =>
      (months?.size ? [...months] : WX_M.map((_, i) => i + 1)).map((m) => wxMonth(c, m)),
    ),
    kinds = [...new Set(all.map((d) => d.storm).filter(Boolean))],
    bits = [
      all.some((d) => d.heat) && ['thermo', 'Hot', 'heat'],
      all.some((d) => d.wet) && [
        'umbrella',
        [...new Set(all.map((d) => d.wet).filter(Boolean))][0],
        'wet',
      ],
      ...kinds.map((k) => ['storm', WX_STORM[k][0], 'storm']),
    ].filter(Boolean);
  return bits.length
    ? `<p class="wx-key">${bits.map(([i, t, k]) => `<span class="wx-k ${k}">${icon(i)}${esc(t)}</span>`).join('')}</p>`
    : '';
}

// A few words for a city's months: "Hot · typhoon peak".
function wxSay(c, months) {
  const ds = [...months].map((m) => wxMonth(c, m)),
    heat = Math.max(0, ...ds.map((d) => d.heat)),
    storm = ds.find((d) => d.peak) || ds.find((d) => d.storm),
    wet = ds.find((d) => d.wet);
  const bits = [
    heat === 2 ? 'Very hot' : heat ? 'Hot' : '',
    wet && wet.wet.replace(/ \(.*\)$/, '').toLowerCase(),
    storm && `${WX_STORM[storm.storm][0].toLowerCase()} ${storm.peak ? 'peak' : 'season'}`,
  ].filter(Boolean);
  return bits.join(' · ').replace(/^./, (x) => x.toUpperCase()) || 'Calm';
}

// What the given months hold across some cities: { heat: [names], wet: [names], storm: {kind: [names]} }.
function wxWhat(stops) {
  const out = { heat: [], hot2: false, wet: [], storm: {}, peak: false };
  for (const { c, months } of stops)
    for (const m of months) {
      const d = wxMonth(c, m);
      if (d.heat && !out.heat.includes(c.name)) out.heat.push(c.name);
      if (d.heat === 2) out.hot2 = true;
      if (d.wet && !out.wet.includes(c.name)) out.wet.push(c.name);
      if (d.storm) {
        const l = (out.storm[d.storm] ??= []);
        if (!l.includes(c.name)) l.push(c.name);
        if (d.peak) out.peak = true;
      }
    }
  return out;
}

// The emergency number that sends an ambulance.
function wxAmbulance(c) {
  const t = c.countryGuide?.emergency || '',
    part = t.split(/·|;/).find((x) => /ambulance/i.test(x)) || t;
  return part.match(/\d{2,5}/)?.[0] || '';
}

// Under a roof in a city: the trip's own stops first, then sights, then a long lunch.
function wxCool(c, ids = []) {
  const pool = (c.items || []).filter((p) => nnIndoor(p) > 0),
    rank = (p) => (ids.includes(p.id) ? 0 : p.kind === 'eat' ? 2 : 1);
  return pool
    .map((p, i) => [p, i])
    .sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1])
    .slice(0, WX_SWAPS)
    .map(([p]) => p);
}
function wxCoolHtml(c, ids, title) {
  const ps = wxCool(c, ids);
  if (!ps.length) return '';
  return `<h4 class="wx-sub">${icon('home')}${esc(title)}</h4><ul class="wx-cool">${ps
    .map(
      (p) =>
        `<li><button type="button" data-action="place" data-id="${p.id}" aria-label="${esc(p.name)}: details"><span class="wx-pic">${visualTag(p.id, '', true, true)}</span><span class="wx-name">${esc(p.name)}</span>${ids.includes(p.id) ? `<small>${icon('check')}On your plan</small>` : ''}</button></li>`,
    )
    .join('')}</ul>`;
}

const wxStep = ([ico, t, s]) =>
  `<li><span class="wx-ico">${icon(ico)}</span><span><b>${esc(t)}</b>${s ? `<small>${esc(s)}</small>` : ''}</span></li>`;
const wxLink = (l, pre) =>
  l
    ? `<p class="wx-link">${icon('eye')}<span>${pre} ${external(l[1], esc(l[0]) + ' ↗')}</span></p>`
    : '';

function wxFold(key, ico, title, body, open) {
  return `<details class="help-fold wx-fold" data-wx="${key}"${open ? ' open' : ''}><summary>${icon(ico)}<span>${esc(title)}</span>${icon('down')}</summary><div class="help-body">${body}</div></details>`;
}

// The sheet: each city's months, then what to do on the day for each kind that is coming.
function wxSheet(stops, focus) {
  const what = wxWhat(stops),
    firsts = stops.map((s) => s.c),
    near = (names) => firsts.find((c) => names.includes(c.name)) || firsts[0],
    trip = stops.some((s) => s.trip),
    folds = [];
  if (what.heat.length) {
    const c = near(what.heat),
      x = c.wx || {},
      n = wxAmbulance(c);
    folds.push(
      wxFold(
        'heat',
        'thermo',
        what.hot2 ? 'A very hot day' : 'A hot day',
        `<ol class="wx-steps">${[
          ['sun', 'Out early', 'Outdoor sights before 10'],
          ['home', 'Inside from 11 to 4', 'Museums, shops, a long lunch, a nap'],
          ['cup', 'Drink before you’re thirsty', 'Water, and something salty'],
          ['walk', 'Shade side, slow pace', 'Hat on, rest every hour'],
          [
            'health',
            'Dizzy, sick, stopped sweating?',
            `Into the cool, sip water, wet the skin.${n ? ` Confused or fainting: call ${n}.` : ''}`,
          ],
        ]
          .map(wxStep)
          .join(
            '',
          )}</ol>${x.hot ? `<p class="wx-local">${icon('pin')}<span>${esc(x.hot)}</span></p>` : ''}${wxLink(x.heat, 'Alerts:')}${wxCoolHtml(c, stops.find((s) => s.c === c)?.ids || [], `Cool places in ${c.name}`)}`,
        focus === 'heat',
      ),
    );
  }
  if (what.wet.length) {
    const c = near(what.wet),
      name = c.wx?.wet?.name || 'Rainy season';
    folds.push(
      wxFold(
        'wet',
        'umbrella',
        `${name.replace(/ \(.*\)$/, '').replace(/^Long and short rains$/, 'Rainy')} days`,
        `<ol class="wx-steps">${[
          ['umbrella', 'Rain most days, often in bursts', 'Wait twenty minutes; it often stops'],
          ['home', 'Keep one dry plan a day', '“What now?” has a Raining switch'],
          ['walk', 'Shoes that dry fast', 'And a spare pair of socks'],
        ]
          .map(wxStep)
          .join(
            '',
          )}</ol>${what.heat.length ? '' : wxCoolHtml(c, stops.find((s) => s.c === c)?.ids || [], `Under a roof in ${c.name}`)}`,
        focus === 'wet',
      ),
    );
  }
  for (const [kind, names] of Object.entries(what.storm)) {
    const c = near(names),
      x = c.wx || {};
    const steps =
      kind === 'flash'
        ? [
            ['clock', 'Storms build after noon', 'Hike and drive early'],
            ['eye', 'Ask before slot canyons', 'Rain far away can flood them'],
            ['up', 'Water rising or muddy?', 'Climb up. Never cross running water.'],
          ]
        : [
            ['calendar', 'Leave a spare day', 'Not right before your flight home'],
            ['eye', 'Check the night before', 'Storms are tracked days ahead'],
            ['train', 'Trains, ferries, flights may stop', 'Free changes are usual'],
            ['home', 'Stay in while it passes', 'Phone charged, water and snacks in'],
            ['coin', 'Ask for refunds after', 'Keep tickets and receipts'],
          ];
    folds.push(
      wxFold(
        kind,
        'storm',
        WX_STORM[kind][2],
        `<ol class="wx-steps">${steps.map(wxStep).join('')}</ol>${x.trains ? `<p class="wx-local">${icon('train')}<span>${esc(x.trains)}</span></p>` : ''}${wxLink(x.warn, 'Warnings:')}`,
        focus === kind,
      ),
    );
  }
  if (folds.length && !folds.some((f) => f.includes(' open>')))
    folds[0] = folds[0].replace('>', ' open>');
  const rows = stops
    .map((s) =>
      trip
        ? `<div class="wx-city mini"><b>${esc(s.c.name)}<small>${esc(wxSay(s.c, s.months))}</small></b>${wxStrip(s.c, s.months, true)}</div>`
        : `<section class="wx-city"><h3>${esc(s.c.name)}</h3>${wxStrip(s.c)}</section>`,
    )
    .join('');
  return `<div class="wx-sheet"><h2>Hot or stormy days</h2>${rows}${trip ? '' : wxKey(stops.map((s) => ({ c: s.c })))}${folds.join('') || `<p class="wx-calm">${icon('sun')}No heat or storm season${trip ? ' on your dates' : ''}.</p>`}<p class="pk-foot">Usual seasons, not a forecast · ${external('https://en.wikivoyage.org/wiki/Tropical_cyclones', 'Wikivoyage ↗')}</p></div>`;
}

// The trip's cities with their months and stops; or one city across its whole year.
function wxTripStops() {
  const ids = new Map();
  rdDayList().forEach((d) => {
    if (d.to) return;
    (ids.get(d.city.id) || ids.set(d.city.id, []).get(d.city.id)).push(
      ...(d.items || []).map((p) => p.id),
    );
  });
  return pkStops()
    .filter((s) => s.months.size)
    .map((s) => ({ c: s.c, months: s.months, ids: ids.get(s.c.id) || [], trip: true }));
}
function wxCityStops(c) {
  const months = new Set(WX_M.map((_, i) => i + 1).filter((m) => wxAny(wxMonth(c, m))));
  return [{ c, months, ids: [], trip: false }];
}

function wxOpen(id, focus) {
  const stops = id === 'trip' ? wxTripStops() : C[id] ? wxCityStops(C[id]) : [];
  if (!stops.length) return;
  showModal(wxSheet(stops, focus), 'Hot or stormy days');
}

// The city's card on the Practical tab: the year at a glance.
function wxCityHtml(c) {
  if (!c.climate) return '';
  const any = WX_M.some((_, i) => wxAny(wxMonth(c, i + 1)));
  return `<section class="wxcard" id="qg-wx" aria-labelledby="wx-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('sun')}</span><div><h3 id="wx-h-${c.id}">Weather by month</h3><p>Usual highs, heat and storms</p></div></header>${wxStrip(c)}${wxKey([{ c }])}${any ? `<div class="fd-actions"><button type="button" class="btn small light" data-action="wx-open" data-id="${c.id}">${icon('storm')} Hot or stormy days</button></div>` : ''}<p class="mv-fine">Usual, not a forecast · NASA POWER 2015–2024</p></section>`;
}

// Ready to go: one row when the trip's dates meet heat, a rainy season or a storm season.
function wxReadyRow() {
  if (!S.startDate) return null;
  const stops = wxTripStops(),
    what = wxWhat(stops),
    kinds = Object.keys(what.storm);
  if (!what.heat.length && !what.wet.length && !kinds.length) return null;
  const bits = [
    what.heat.length && (what.hot2 ? 'Very hot' : 'Hot'),
    what.wet.length && 'rainy season',
    ...kinds.map((k) => WX_STORM[k][1].toLowerCase()),
  ].filter(Boolean);
  const short = bits
      .slice(0, 2)
      .join(' · ')
      .replace(/^./, (x) => x.toUpperCase()),
    ico = kinds.length ? 'storm' : what.heat.length ? 'thermo' : 'umbrella';
  return {
    id: 'weather',
    ico,
    title: 'Hot or stormy days',
    short,
    more: `${stops.map((s) => `<div class="wx-city mini"><b>${esc(s.c.name)}<small>${esc(wxSay(s.c, s.months))}</small></b>${wxStrip(s.c, s.months, true)}</div>`).join('')}<button class="btn light small" data-action="wx-open" data-id="trip">${icon(ico)} What to do on the day</button>`,
  };
}

// Today: one chip when the day falls in heat or a storm or rainy season.
function wxTodayHtml(c, dateStr) {
  const d = wxMonth(c, Number(dateStr.slice(5, 7)));
  if (!wxAny(d)) return '';
  const [ico, say, key] = d.storm
    ? [
        'storm',
        d.heat
          ? `${d.heat === 2 ? 'Very hot' : 'Hot'} · ${WX_STORM[d.storm][1].toLowerCase()}`
          : `${WX_STORM[d.storm][1]} · check tonight`,
        d.heat ? 'heat' : d.storm,
      ]
    : d.heat
      ? ['thermo', d.heat === 2 ? 'Very hot · in by 11' : 'Hot · out early, in at midday', 'heat']
      : ['umbrella', `${d.wet.replace(/ \(.*\)$/, '')} · keep a dry plan`, 'wet'];
  return `<button type="button" class="wx-today" data-action="wx-open" data-id="trip" data-key="${key}">${icon(ico)}<span>${esc(say)}</span>${icon('arrow')}</button>`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action="wx-open"]');
  if (b) wxOpen(b.dataset.id, b.dataset.key);
});
