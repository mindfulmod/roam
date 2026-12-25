// Hot or stormy days: what the weather usually does each month, and what to do on the day.
// Heat and storms are the weather worries that change a trip, not just a coat: heat stroke in a
// Japanese August, a typhoon that stops the Shinkansen, a rainy season that turns every day grey.
// People cope far better when they know ahead what to expect and have a plan B ready, so:
//   - a 12-month strip per city (heat, rainy season, storm season, usual high) on the Practical
//     tab, and the trip's months marked on it in the trip's own sheet
//   - "A very hot day", "Rainy season days", "Typhoon day": a few short steps each, the country's
//     own alert service and train rules, and the city's places under a roof as cool swaps
//   - Ready to go row before the trip, and one chip in Today on a hot or stormy-season day
//   - Freezing months too (icy paths, short light, numb fingers), and in Today a live check of
//     the next three days that flags a heatwave or cold snap well past the usual (Open-Meteo,
//     asked only for the city's own point, never the traveller's).
// Data: data/wx.json (seasons by month per country, city over country, merged into c.wx by
// build.mjs) and data/climate.json (heat, from highs and humidity). Usual seasons, not forecasts.

const WX_M = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const WX_STORM = {
  typhoon: ['Typhoon', 'Typhoon season', 'A typhoon day'],
  hurricane: ['Hurricane', 'Hurricane season', 'A hurricane day'],
  cyclone: ['Cyclone', 'Cyclone season', 'A cyclone day'],
  winter: ['Winter storms', 'Winter storms', 'A stormy winter day'],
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

// 0 fine, 1 freezing (icy paths likely), 2 very cold (bare skin hurts within minutes in wind).
function wxCold(c, m0) {
  const w = c?.climate;
  if (!w) return 0;
  const hi = w.hi[m0],
    lo = w.lo[m0];
  if (hi <= -4 || lo <= -13) return 2;
  if (lo <= -3 && hi <= 4) return 1;
  return 0;
}

// Hours of daylight in the middle of a month (1-12): sunrise to sunset with the usual 0.833°
// for refraction and the sun's disc. 0 = polar night, 24 = midnight sun.
function wxLight(c, m) {
  if (!Number.isFinite(c?.lat)) return null;
  const rad = Math.PI / 180,
    n = Math.round(15 + 30.44 * (m - 1)),
    dec = 23.44 * Math.sin((2 * Math.PI * (284 + n)) / 365) * rad,
    lat = c.lat * rad,
    x = (Math.sin(-0.833 * rad) - Math.sin(lat) * Math.sin(dec)) / (Math.cos(lat) * Math.cos(dec));
  if (x >= 1) return 0;
  if (x <= -1) return 24;
  return (2 * Math.acos(x)) / rad / 15;
}

// What a month (1-12) usually brings in a city.
function wxMonth(c, m) {
  const x = c?.wx || {},
    storm = x.storm?.m.includes(m) ? x.storm.kind : null;
  return {
    m,
    heat: wxHeat(c, m - 1),
    cold: wxCold(c, m - 1),
    wet: x.wet?.m.includes(m) ? x.wet.name : null,
    storm,
    peak: Boolean(storm && x.storm.peak?.includes(m)),
    hi: c?.climate?.hi[m - 1],
  };
}
const wxAny = (d) => d.heat || d.cold || d.wet || d.storm;

// The strip: twelve small cells, the trip's months lit.
function wxCell(c, m, on, word = false) {
  const d = wxMonth(c, m),
    ico = d.storm ? 'storm' : d.heat ? 'thermo' : d.cold ? 'snow' : d.wet ? 'umbrella' : '',
    say = [
      PK_MONTH[m - 1],
      d.hi != null && `highs about ${d.hi}°C`,
      d.heat === 2 ? 'very hot' : d.heat ? 'hot' : '',
      d.cold === 2 ? 'very cold' : d.cold ? 'freezing' : '',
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
    d.cold && `cold c${d.cold}`,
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
      all.some((d) => d.cold) && ['snow', 'Freezing', 'cold'],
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
    cold = Math.max(0, ...ds.map((d) => d.cold)),
    storm = ds.find((d) => d.peak) || ds.find((d) => d.storm),
    wet = ds.find((d) => d.wet);
  const bits = [
    heat === 2 ? 'Very hot' : heat ? 'Hot' : '',
    cold === 2 ? 'Very cold' : cold ? 'Freezing' : '',
    wet && wet.wet.replace(/ \(.*\)$/, '').toLowerCase(),
    storm &&
      (storm.storm === 'winter'
        ? 'winter storms'
        : `${WX_STORM[storm.storm][0].toLowerCase()} ${storm.peak ? 'peak' : 'season'}`),
  ].filter(Boolean);
  return bits.join(' · ').replace(/^./, (x) => x.toUpperCase()) || 'Calm';
}

// What the given months hold across some cities: { heat: [names], wet: [names], storm: {kind: [names]} }.
function wxWhat(stops) {
  const out = {
    heat: [],
    hot2: false,
    cold: [],
    cold2: false,
    coldM: {},
    wet: [],
    storm: {},
    peak: false,
  };
  for (const { c, months } of stops)
    for (const m of months) {
      const d = wxMonth(c, m);
      if (d.heat && !out.heat.includes(c.name)) out.heat.push(c.name);
      if (d.heat === 2) out.hot2 = true;
      if (d.cold && !out.cold.includes(c.name)) out.cold.push(c.name);
      if (d.cold === 2) out.cold2 = true;
      // The coldest month a city is seen in, for its hours of light.
      if (d.cold && !(c.climate.hi[out.coldM[c.name] - 1] <= c.climate.hi[m - 1]))
        out.coldM[c.name] = m;
      if (d.wet && !out.wet.includes(c.name)) out.wet.push(c.name);
      if (d.storm) {
        const l = (out.storm[d.storm] ??= []);
        if (!l.includes(c.name)) l.push(c.name);
        if (d.peak) out.peak = true;
      }
    }
  return out;
}

// The sheet's name from what it holds: "Hot or stormy days", "Cold days", "Rainy days".
function wxTitle(what) {
  const w = [
    what.heat.length && 'hot',
    what.cold.length && 'cold',
    Object.keys(what.storm).length ? 'stormy' : what.wet.length && 'rainy',
  ].filter(Boolean);
  if (!w.length) return 'Hot or stormy days';
  const t = w.length > 1 ? `${w.slice(0, -1).join(', ')} or ${w.at(-1)}` : w[0];
  return `${t[0].toUpperCase()}${t.slice(1)} days`;
}

// "About 7 h of light", "No sunrise" or nothing when days are long enough not to matter.
function wxLightStep(c, m) {
  const h = wxLight(c, m);
  if (h == null || h >= 10) return null;
  if (h < 0.5)
    return ['moon', 'No sunrise this month', 'Blue twilight at midday; city lights after'];
  return ['sun', `About ${Math.round(h)} h of daylight`, 'Outdoor sights around midday'];
}

// The emergency number that sends an ambulance.
function wxAmbulance(c) {
  const t = c.countryGuide?.emergency || '',
    part = t.split(/·|;/).find((x) => /ambulance|medical/i.test(x)) || t;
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
// fc: a forecast heatwave or cold snap from Today ({ kind, c, t, day, usual }), which brings its
// fold in even outside the usual season.
function wxSheet(stops, focus, fc) {
  const what = wxWhat(stops),
    firsts = stops.map((s) => s.c),
    trip = stops.some((s) => s.trip),
    folds = [];
  if (fc?.kind === 'heat') what.heat = [fc.c.name, ...what.heat.filter((n) => n !== fc.c.name)];
  if (fc?.kind === 'cold') {
    what.cold = [fc.c.name, ...what.cold.filter((n) => n !== fc.c.name)];
    what.coldM[fc.c.name] ??= Number(fc.day.slice(5, 7));
    if (fc.t <= -15) what.cold2 = true;
  }
  if (fc?.kind === 'heat' && fc.t >= 38) what.hot2 = true;
  if (fc && !firsts.includes(fc.c)) firsts.unshift(fc.c);
  const near = (names) => firsts.find((c) => names.includes(c.name)) || firsts[0];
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
  if (what.cold.length) {
    const c = near(what.cold),
      x = c.wx || {},
      n = wxAmbulance(c),
      light = wxLightStep(c, what.coldM[c.name] || 1);
    folds.push(
      wxFold(
        'cold',
        'snow',
        what.cold2 ? 'A very cold day' : 'A freezing day',
        `<ol class="wx-steps">${[
          ['shirt', 'Loose layers, hat, mittens', 'Scarf over the face. Stay dry: sweat chills.'],
          ['walk', 'Icy paths: small, flat steps', 'Shoes with grip; slip-on spikes help'],
          light,
          ['cup', 'Warm up every hour or two', 'A café, a museum, a station'],
          [
            'health',
            'Numb, white or waxy skin?',
            `Indoors, warm water (not hot), don’t rub. Shivering hard, confused or drowsy${n ? `: call ${n}` : ': get help'}.`,
          ],
        ]
          .filter(Boolean)
          .map(wxStep)
          .join(
            '',
          )}</ol>${x.cold ? `<p class="wx-local">${icon('pin')}<span>${esc(x.cold)}</span></p>` : ''}${wxLink(x.chill, 'Alerts:')}${what.heat.length ? '' : wxCoolHtml(c, stops.find((s) => s.c === c)?.ids || [], `Warm places in ${c.name}`)}`,
        focus === 'cold',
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
          )}</ol>${what.heat.length || what.cold.length ? '' : wxCoolHtml(c, stops.find((s) => s.c === c)?.ids || [], `Under a roof in ${c.name}`)}`,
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
        : kind === 'winter'
          ? [
              ['eye', 'Roads and weather, every morning', 'And again before you set off'],
              ['ban', 'A closed road stays closed', 'Roads can shut with little warning'],
              what.cold.length
                ? null
                : wxLightStep(
                    c,
                    stops.find((s) => s.c === c)?.trip
                      ? [...stops.find((s) => s.c === c).months][0]
                      : 1,
                  ),
              ['calendar', 'Keep days easy to swap', 'A long drive can wait for a calm one'],
              ['home', 'Stay in while it passes', 'Tours often move or refund'],
            ].filter(Boolean)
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
        `<ol class="wx-steps">${steps.map(wxStep).join('')}</ol>${x.trains ? `<p class="wx-local">${icon('train')}<span>${esc(x.trains)}</span></p>` : ''}${wxLink(x.warn, 'Warnings:')}${wxLink(c.winter?.map, 'Roads:')}`,
        focus === kind,
      ),
    );
  }
  if (folds.length && !folds.some((f) => f.includes(' open>')))
    folds[0] = folds[0].replace('>', ' open>');
  const rows = stops
    .map((s) =>
      trip
        ? `<div class="wx-city mini"><b>${esc(s.c.name)}<small>${esc(fc?.c === s.c && wxSay(s.c, s.months) === 'Calm' ? (fc.kind === 'heat' ? 'Heatwave due' : 'Cold snap due') : wxSay(s.c, s.months))}</small></b>${wxStrip(s.c, s.months, true)}</div>`
        : `<section class="wx-city"><h3>${esc(s.c.name)}</h3>${wxStrip(s.c)}</section>`,
    )
    .join('');
  const title = wxTitle(what),
    fcLine = fc
      ? `<p class="wx-fcline">${icon(fc.kind === 'heat' ? 'thermo' : 'snow')}<span><b>${wxDeg(fc.t)}</b> ${esc(wxDayWord(fc.day))} in ${esc(fc.c.name)}<small>${wxUsual(fc)}</small></span></p>`
      : '';
  return `<div class="wx-sheet"><h2>${title}</h2>${fcLine}${rows}${trip ? '' : wxKey(stops.map((s) => ({ c: s.c })))}${folds.join('') || `<p class="wx-calm">${icon('sun')}No heat, cold or storm season${trip ? ' on your dates' : ''}.</p>`}<p class="pk-foot">${fc ? `Forecast by ${external('https://open-meteo.com/', 'Open-Meteo ↗')} (CC BY 4.0) · ` : ''}Usual seasons, not a forecast · ${external('https://en.wikivoyage.org/wiki/Tropical_cyclones', 'Wikivoyage ↗')}</p></div>`;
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

function wxOpen(id, focus, fcCity) {
  const stops = id === 'trip' ? wxTripStops() : C[id] ? wxCityStops(C[id]) : [],
    fc = fcCity && C[fcCity] ? wxFcAlert(C[fcCity], wxIso(new Date())) : null;
  if (!stops.length && !fc) return;
  const html = wxSheet(stops, fc?.kind || focus, fc);
  showModal(html, html.match(/<h2>(.*?)<\/h2>/)[1]);
}

// The card's button: the sheet's own name, with snow when cold is all there is.
function wxCityButton(c) {
  const what = wxWhat(wxCityStops(c)),
    only = !what.heat.length && !what.wet.length && !Object.keys(what.storm).length;
  return `${icon(only ? 'snow' : 'storm')} ${wxTitle(what)}`;
}

// The city's card on the Practical tab: the year at a glance.
function wxCityHtml(c) {
  if (!c.climate) return '';
  const any = WX_M.some((_, i) => wxAny(wxMonth(c, i + 1)));
  return `<section class="wxcard" id="qg-wx" aria-labelledby="wx-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('sun')}</span><div><h3 id="wx-h-${c.id}">Weather by month</h3><p>Usual highs, heat and storms</p></div></header>${wxStrip(c)}${wxKey([{ c }])}${any ? `<div class="fd-actions"><button type="button" class="btn small light" data-action="wx-open" data-id="${c.id}">${wxCityButton(c)}</button></div>` : ''}<p class="mv-fine">Usual, not a forecast · NASA POWER 2015–2024</p></section>`;
}

// Ready to go: one row when the trip's dates meet heat, a rainy season or a storm season.
function wxReadyRow() {
  if (!S.startDate) return null;
  const stops = wxTripStops(),
    what = wxWhat(stops),
    kinds = Object.keys(what.storm);
  if (!what.heat.length && !what.cold.length && !what.wet.length && !kinds.length) return null;
  const bits = [
    what.heat.length && (what.hot2 ? 'Very hot' : 'Hot'),
    what.cold.length && (what.cold2 ? 'Very cold' : 'Freezing'),
    what.wet.length && 'rainy season',
    ...kinds.map((k) => WX_STORM[k][1].toLowerCase()),
  ].filter(Boolean);
  const short = bits
      .slice(0, 2)
      .join(' · ')
      .replace(/^./, (x) => x.toUpperCase()),
    ico = kinds.length
      ? 'storm'
      : what.heat.length
        ? 'thermo'
        : what.cold.length
          ? 'snow'
          : 'umbrella';
  return {
    id: 'weather',
    ico,
    title: wxTitle(what),
    short,
    more: `${stops.map((s) => `<div class="wx-city mini"><b>${esc(s.c.name)}<small>${esc(wxSay(s.c, s.months))}</small></b>${wxStrip(s.c, s.months, true)}</div>`).join('')}<button class="btn light small" data-action="wx-open" data-id="trip">${icon(ico)} What to do on the day</button>`,
  };
}

// Today: one chip when the day falls in heat or a storm or rainy season.
function wxTodayHtml(c, dateStr) {
  const d = wxMonth(c, Number(dateStr.slice(5, 7)));
  if (!wxAny(d)) return '';
  const [ico, say, key] =
    d.storm === 'winter'
      ? [
          d.cold ? 'snow' : 'storm',
          `${d.cold === 2 ? 'Very cold, cover up' : d.cold ? 'Freezing' : 'Icy'} · storms can blow in`,
          'winter',
        ]
      : d.storm
        ? [
            'storm',
            d.heat
              ? `${d.heat === 2 ? 'Very hot' : 'Hot'} · ${WX_STORM[d.storm][1].toLowerCase()}`
              : `${WX_STORM[d.storm][1]} · check tonight`,
            d.heat ? 'heat' : d.storm,
          ]
        : d.heat
          ? [
              'thermo',
              d.heat === 2 ? 'Very hot · in by 11' : 'Hot · out early, in at midday',
              'heat',
            ]
          : d.cold
            ? [
                'snow',
                d.cold === 2 ? 'Very cold · cover up, warm up often' : 'Freezing · icy paths',
                'cold',
              ]
            : ['umbrella', `${d.wet.replace(/ \(.*\)$/, '')} · keep a dry plan`, 'wet'];
  return `<button type="button" class="wx-today" data-action="wx-open" data-id="trip" data-key="${key}">${icon(ico)}<span>${esc(say)}</span>${icon('arrow')}</button>`;
}

// A heatwave or a cold snap: the next three days' forecast for the day's city, checked once a
// day, flagged only when it runs well past the usual for the month. Asks Open-Meteo (free for
// non-commercial apps, CC BY 4.0) with the city's own point; nothing about the traveller.
const WX_FC_KEY = 'tr-wx-fc';
const wxFcAsked = new Set();
const wxIso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function wxFcAll() {
  try {
    return JSON.parse(localStorage.getItem(WX_FC_KEY) || '{}') || {};
  } catch {
    return {};
  }
}
// "today", "tomorrow" or the weekday.
function wxDayWord(day) {
  const t = new Date(),
    d = new Date(`${day}T12:00:00`),
    n = Math.round((d - new Date(`${wxIso(t)}T12:00:00`)) / 864e5);
  if (n <= 0) return 'today';
  if (n === 1) return 'tomorrow';
  return d.toLocaleDateString('en', { weekday: 'long' });
}
// The first of the next three days that runs far past the usual: heat at 31° and 6° over the
// usual high, or 35° and 3° over; cold at a low of -5° and 8° under the usual low, -15° and 4°
// under, or a high of -10° and 5° under the usual high.
function wxFcAlert(c, from) {
  const f = wxFcAll()[c.id],
    w = c.climate;
  if (!f || !w) return null;
  for (const [day, hi, lo] of f.d) {
    if (day < from) continue;
    if (day > wxIso(new Date(new Date(`${from}T12:00:00`).getTime() + 2 * 864e5))) break;
    const m = Number(day.slice(5, 7)) - 1;
    // Always past the usual too, so a normal 43° May in Agra or -17° January night in
    // Montreal stays quiet: the usual-season chip already covers those.
    const uh = w.hi[m],
      ul = w.lo[m];
    if ((hi >= 31 && hi >= uh + 6) || (hi >= 35 && hi >= uh + 3))
      return { kind: 'heat', c, t: Math.round(hi), day, usual: uh };
    if ((lo <= -5 && lo <= ul - 8) || (lo <= -15 && lo <= ul - 4))
      return { kind: 'cold', c, t: Math.round(lo), day, usual: ul };
    if (hi <= -10 && hi <= uh - 5)
      return { kind: 'cold', c, t: Math.round(hi), day, usual: uh, high: true };
  }
  return null;
}
// −13° with a true minus (a hyphen reads as a dash at a glance), and what it is measured against.
const wxDeg = (n) => `${n < 0 ? '−' : ''}${Math.abs(n)}°`;
const wxUsual = (a) =>
  a.kind === 'heat'
    ? `Usually ${wxDeg(a.usual)}`
    : `Usual ${a.high ? 'high' : 'low'} ${wxDeg(a.usual)}`;
function wxFcChip(c, date) {
  const a = wxFcAlert(c, date);
  if (!a) return `<span class="wx-fc" data-city="${c.id}" data-date="${date}" hidden></span>`;
  const heat = a.kind === 'heat',
    day = wxDayWord(a.day);
  return `<button type="button" class="wx-today wx-fc on ${a.kind}" data-action="wx-open" data-id="trip" data-fc="${c.id}" data-city="${c.id}" data-date="${date}">${icon(heat ? 'thermo' : 'snow')}<span>${heat ? 'Heatwave' : 'Cold snap'} ${esc(day)}<small><b class="wx-t">${wxDeg(a.t)}</b> · ${wxUsual(a).toLowerCase()}</small></span>${icon('arrow')}</button>`;
}
// Today's line: the chip from what is kept, and a fresh look once a day when online.
function wxFcHtml(c, date) {
  if (!c?.climate || !Number.isFinite(c.lat)) return '';
  const f = wxFcAll()[c.id],
    today = wxIso(new Date());
  if ((!f || f.at !== today) && !wxFcAsked.has(c.id) && navigator.onLine !== false)
    wxFcFetch(c, today);
  return wxFcChip(c, date);
}
async function wxFcFetch(c, today) {
  wxFcAsked.add(c.id);
  try {
    const q = new URLSearchParams({
        latitude: c.lat.toFixed(2),
        longitude: c.lon.toFixed(2),
        daily: 'temperature_2m_max,temperature_2m_min,uv_index_max',
        timezone: 'auto',
        forecast_days: '4',
      }),
      r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
    if (!r.ok) return;
    const j = await r.json(),
      t = j.daily?.time || [],
      d = t
        .map((day, i) => [
          day,
          j.daily.temperature_2m_max[i],
          j.daily.temperature_2m_min[i],
          // The day's strongest sun (src/sun.js); null where the forecast has none.
          j.daily.uv_index_max?.[i] ?? null,
        ])
        .filter(([, hi, lo]) => Number.isFinite(hi) && Number.isFinite(lo));
    if (!d.length) return;
    const all = wxFcAll();
    // Keep only fresh entries: old cities drop off after a day.
    for (const k of Object.keys(all)) if (all[k].at !== today) delete all[k];
    all[c.id] = { at: today, d };
    localStorage.setItem(WX_FC_KEY, JSON.stringify(all));
    document.querySelectorAll(`.wx-fc[data-city="${c.id}"]`).forEach((el) => {
      el.outerHTML = wxFcChip(c, el.dataset.date);
    });
    if (typeof uvSwap === 'function') uvSwap(c);
  } catch {
    // Offline or blocked: the usual-season chip still stands.
  }
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action="wx-open"]');
  if (b) wxOpen(b.dataset.id, b.dataset.key, b.dataset.fc);
});
